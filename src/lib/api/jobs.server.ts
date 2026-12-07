import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getSupabaseAdmin, getSupabaseClient, isSupabaseConfigured, verifyAdminSession } from "../supabase.server";
import { serverCache } from "../cache.server";
import { sanitizeText, verifyEmailAddress } from "../security/sanitize";
import { getActiveEmailConfig, sendEmailMessage } from "./email.server";

export type StoredJobPosting = {
  id: string;
  title: string;
  department: string;
  location: string;
  type: "Full-Time" | "Part-Time" | "Contract" | "Internship";
  experience: string;
  salaryRange?: string;
  description: string;
  requirements: string[];
  benefits: string[];
  status: "Open" | "Closed";
  createdAt: string;
  applicantCount?: number;
};

export type StoredJobApplication = {
  id: string;
  name: string;
  email: string;
  phone: string;
  position: string;
  cvLink?: string;
  coverNote?: string;
  status: "New" | "Reviewed" | "Shortlisted" | "Hired" | "Rejected";
  submittedAt: string;
};

const JOBS_CONFIG_ID = "system-config-jobs";
const APPLICATIONS_CONFIG_ID = "system-config-job-applications";
const JOBS_CACHE_KEY = "public:jobs";

const jobInputSchema = z.object({
  id: z.string().max(120).optional(),
  title: z.string().min(1).max(200).trim(),
  department: z.string().min(1).max(120).trim(),
  location: z.string().min(1).max(200).trim(),
  type: z.enum(["Full-Time", "Part-Time", "Contract", "Internship"]).default("Full-Time"),
  experience: z.string().min(1).max(120).trim(),
  salaryRange: z.string().max(160).optional(),
  description: z.string().min(1).max(5000).trim(),
  requirements: z.array(z.string().max(500)).default([]),
  benefits: z.array(z.string().max(500)).default([]),
  status: z.enum(["Open", "Closed"]).default("Open"),
  createdAt: z.string().max(40).optional(),
  applicantCount: z.number().int().nonnegative().optional(),
});

async function readJobsFromSupabase(): Promise<StoredJobPosting[]> {
  if (!isSupabaseConfigured()) return [];
  const client = getSupabaseAdmin() || getSupabaseClient();
  if (!client) return [];

  try {
    const { data, error } = await client
      .from("audit_logs")
      .select("details")
      .eq("id", JOBS_CONFIG_ID)
      .maybeSingle();

    if (error || !data?.details) return [];
    const parsed = JSON.parse(data.details);
    if (Array.isArray(parsed)) return parsed as StoredJobPosting[];
    if (Array.isArray(parsed?.jobs)) return parsed.jobs as StoredJobPosting[];
    return [];
  } catch (err) {
    console.warn("[jobs.server] Failed to read jobs from Supabase:", err);
    return [];
  }
}

async function persistJobsToSupabase(jobs: StoredJobPosting[], user = "Admin Console"): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured on the server." };
  }
  const client = getSupabaseAdmin();
  if (!client) {
    return { ok: false, error: "Supabase admin client unavailable." };
  }

  const { error } = await client.from("audit_logs").upsert({
    id: JOBS_CONFIG_ID,
    timestamp: new Date().toISOString(),
    action: "JOBS_CONFIG_SYNC",
    category: "System",
    details: JSON.stringify({ jobs }),
    user,
  });

  if (error) {
    console.error("[jobs.server] Failed to persist jobs to Supabase:", error.message);
    return { ok: false, error: error.message };
  }

  serverCache.invalidateTags("jobs");
  return { ok: true };
}

async function readApplicationsFromSupabase(): Promise<StoredJobApplication[]> {
  if (!isSupabaseConfigured()) return [];
  const client = getSupabaseAdmin() || getSupabaseClient();
  if (!client) return [];

  try {
    const { data, error } = await client
      .from("audit_logs")
      .select("details")
      .eq("id", APPLICATIONS_CONFIG_ID)
      .maybeSingle();

    if (error || !data?.details) return [];
    const parsed = JSON.parse(data.details);
    if (Array.isArray(parsed)) return parsed as StoredJobApplication[];
    if (Array.isArray(parsed?.applications)) return parsed.applications as StoredJobApplication[];
    return [];
  } catch (err) {
    console.warn("[jobs.server] Failed to read job applications from Supabase:", err);
    return [];
  }
}

async function persistApplicationsToSupabase(
  applications: StoredJobApplication[],
  user = "Careers Portal"
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured on the server." };
  }
  const client = getSupabaseAdmin();
  if (!client) {
    return { ok: false, error: "Supabase admin client unavailable." };
  }

  const { error } = await client.from("audit_logs").upsert({
    id: APPLICATIONS_CONFIG_ID,
    timestamp: new Date().toISOString(),
    action: "JOB_APPLICATIONS_SYNC",
    category: "System",
    details: JSON.stringify({ applications }),
    user,
  });

  if (error) {
    console.error("[jobs.server] Failed to persist job applications to Supabase:", error.message);
    return { ok: false, error: error.message };
  }

  return { ok: true };
}

export const getJobsServerFn = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const jobs = await serverCache.getOrSet(
      JOBS_CACHE_KEY,
      () => readJobsFromSupabase(),
      60,
      ["jobs"],
      30
    );
    return { success: true, jobs };
  } catch (err: any) {
    console.warn("[getJobsServerFn] Error loading jobs:", err?.message || err);
    return { success: true, jobs: [] as StoredJobPosting[] };
  }
});

export const saveJobServerFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      authToken: z.string().optional(),
      job: jobInputSchema,
    })
  )
  .handler(async ({ data }) => {
    const auth = await verifyAdminSession(data.authToken);
    if (!auth.valid) {
      return { success: false, error: auth.error || "Unauthorized admin access." };
    }

    const user = auth.user?.email || "Staff Admin";
    const existingJobs = await readJobsFromSupabase();
    const isUpdate = Boolean(data.job.id && existingJobs.some((j) => j.id === data.job.id));

    const cleanJob: StoredJobPosting = {
      id: isUpdate ? data.job.id! : data.job.id || `job-${Date.now()}`,
      title: sanitizeText(data.job.title, 200),
      department: sanitizeText(data.job.department, 120),
      location: sanitizeText(data.job.location, 200),
      type: data.job.type,
      experience: sanitizeText(data.job.experience, 120),
      salaryRange: data.job.salaryRange ? sanitizeText(data.job.salaryRange, 160) : undefined,
      description: sanitizeText(data.job.description, 5000),
      requirements: data.job.requirements.map((r) => sanitizeText(r, 500)).filter(Boolean),
      benefits: data.job.benefits.map((b) => sanitizeText(b, 500)).filter(Boolean),
      status: data.job.status,
      createdAt:
        (isUpdate ? existingJobs.find((j) => j.id === data.job.id)?.createdAt : data.job.createdAt) ||
        new Date().toISOString().split("T")[0],
      applicantCount: isUpdate
        ? existingJobs.find((j) => j.id === data.job.id)?.applicantCount ?? data.job.applicantCount ?? 0
        : data.job.applicantCount ?? 0,
    };

    const nextJobs = isUpdate
      ? existingJobs.map((j) => (j.id === cleanJob.id ? cleanJob : j))
      : [cleanJob, ...existingJobs];

    const saved = await persistJobsToSupabase(nextJobs, user);
    if (!saved.ok) {
      return { success: false, error: saved.error || "Failed to save job vacancy to database." };
    }

    // Write human-readable audit log entry
    try {
      const client = getSupabaseAdmin();
      if (client) {
        await client.from("audit_logs").insert({
          id: `log-job-${Date.now()}`,
          timestamp: new Date().toISOString(),
          action: isUpdate ? "Job Vacancy Updated" : "Job Vacancy Created",
          category: "System",
          details: isUpdate
            ? `Updated vacancy "${cleanJob.title}" (${cleanJob.department}, ${cleanJob.status})`
            : `Published new job opening: "${cleanJob.title}" in ${cleanJob.department} (${cleanJob.location})`,
          user,
        });
      }
    } catch {}

    return { success: true, job: cleanJob, jobs: nextJobs };
  });

export const deleteJobServerFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      authToken: z.string().optional(),
      jobId: z.string().min(1).max(120),
    })
  )
  .handler(async ({ data }) => {
    const auth = await verifyAdminSession(data.authToken);
    if (!auth.valid) {
      return { success: false, error: auth.error || "Unauthorized admin access." };
    }

    const user = auth.user?.email || "Staff Admin";
    const existingJobs = await readJobsFromSupabase();
    const target = existingJobs.find((j) => j.id === data.jobId);
    const nextJobs = existingJobs.filter((j) => j.id !== data.jobId);

    const saved = await persistJobsToSupabase(nextJobs, user);
    if (!saved.ok) {
      return { success: false, error: saved.error || "Failed to delete job vacancy." };
    }

    try {
      const client = getSupabaseAdmin();
      if (client) {
        await client.from("audit_logs").insert({
          id: `log-job-del-${Date.now()}`,
          timestamp: new Date().toISOString(),
          action: "Job Vacancy Deleted",
          category: "System",
          details: `Removed job vacancy: "${target?.title || data.jobId}"`,
          user,
        });
      }
    } catch {}

    return { success: true, jobs: nextJobs };
  });

export const toggleJobStatusServerFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      authToken: z.string().optional(),
      jobId: z.string().min(1).max(120),
    })
  )
  .handler(async ({ data }) => {
    const auth = await verifyAdminSession(data.authToken);
    if (!auth.valid) {
      return { success: false, error: auth.error || "Unauthorized admin access." };
    }

    const user = auth.user?.email || "Staff Admin";
    const existingJobs = await readJobsFromSupabase();
    let updatedJob: StoredJobPosting | null = null;
    const nextJobs = existingJobs.map((j) => {
      if (j.id === data.jobId) {
        const nextStatus: "Open" | "Closed" = j.status === "Open" ? "Closed" : "Open";
        updatedJob = { ...j, status: nextStatus };
        return updatedJob;
      }
      return j;
    });

    if (!updatedJob) {
      return { success: false, error: "Job vacancy not found." };
    }

    const saved = await persistJobsToSupabase(nextJobs, user);
    if (!saved.ok) {
      return { success: false, error: saved.error || "Failed to update job status." };
    }

    try {
      const client = getSupabaseAdmin();
      if (client) {
        await client.from("audit_logs").insert({
          id: `log-job-status-${Date.now()}`,
          timestamp: new Date().toISOString(),
          action: "Job Status Toggled",
          category: "System",
          details: `Vacancy "${(updatedJob as StoredJobPosting).title}" status changed to ${(updatedJob as StoredJobPosting).status}`,
          user,
        });
      }
    } catch {}

    return { success: true, job: updatedJob, jobs: nextJobs };
  });

export const submitJobApplicationServerFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      name: z.string().min(1).max(150).trim(),
      email: z.string().min(3).max(180).trim(),
      phone: z.string().min(6).max(30).trim(),
      position: z.string().min(1).max(200).trim(),
      cvLink: z.string().max(500).optional(),
      coverNote: z.string().max(3000).optional(),
    })
  )
  .handler(async ({ data }) => {
    const emailCheck = verifyEmailAddress(data.email);
    if (!emailCheck.valid) {
      return { success: false, error: emailCheck.error || "Please provide a valid email address." };
    }

    const cleanName = sanitizeText(data.name, 150);
    const cleanPhone = sanitizeText(data.phone, 30);
    const cleanPosition = sanitizeText(data.position, 200);
    const cleanCvLink = data.cvLink ? sanitizeText(data.cvLink, 500) : "";
    const cleanCoverNote = data.coverNote ? sanitizeText(data.coverNote, 3000) : "";

    const newApplication: StoredJobApplication = {
      id: `app-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      email: emailCheck.normalized,
      phone: cleanPhone,
      position: cleanPosition,
      cvLink: cleanCvLink || undefined,
      coverNote: cleanCoverNote || undefined,
      status: "New",
      submittedAt: new Date().toISOString(),
    };

    // 1. Save full structured application permanently in Supabase
    const existingApps = await readApplicationsFromSupabase();
    const savedApp = await persistApplicationsToSupabase([newApplication, ...existingApps], "Careers Portal");
    if (!savedApp.ok) {
      return { success: false, error: "Could not save your application right now. Please try again." };
    }

    // 2. Increment applicantCount on matching job vacancy in Supabase
    try {
      const existingJobs = await readJobsFromSupabase();
      let matched = false;
      const nextJobs = existingJobs.map((j) => {
        if (j.title.toLowerCase() === cleanPosition.toLowerCase()) {
          matched = true;
          return { ...j, applicantCount: (j.applicantCount || 0) + 1 };
        }
        return j;
      });
      if (matched) {
        await persistJobsToSupabase(nextJobs, "Career Portal");
      }
    } catch (err) {
      console.warn("[submitJobApplicationServerFn] Could not increment applicant count:", err);
    }

    // 3. Log application in Supabase audit_logs
    try {
      const client = getSupabaseAdmin();
      if (client) {
        await client.from("audit_logs").insert({
          id: `log-app-${Date.now()}`,
          timestamp: new Date().toISOString(),
          action: "Job Application Received",
          category: "System",
          details: `${cleanName} (${cleanPhone}, ${emailCheck.normalized}) applied for "${cleanPosition}"${cleanCvLink ? ` · CV: ${cleanCvLink}` : ""}`,
          user: "Careers Portal",
        });
      }
    } catch (err) {
      console.warn("[submitJobApplicationServerFn] Audit log insert error:", err);
    }

    // 4. Notify Admin via email (non-blocking if email fails)
    try {
      const emailCfg = await getActiveEmailConfig();
      const adminTo = emailCfg.adminEmail || "m.shaiesfragrances@gmail.com";
      const digitsPhone = cleanPhone.replace(/[^0-9]/g, "");
      const waPhone = digitsPhone.startsWith("0") ? `92${digitsPhone.slice(1)}` : digitsPhone;
      const waUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(
        `Assalam-o-Alaikum ${cleanName}, thank you for applying for the ${cleanPosition} role at M.shaies Fragrances.`
      )}`;
      const safeCvHref = /^https?:\/\//i.test(cleanCvLink) ? cleanCvLink : "";
      const html = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 620px; margin: 0 auto; padding: 24px; background: #faf7f2; border: 1.5px solid #d4af37; border-radius: 14px;">
          <h2 style="margin: 0 0 6px; color: #12100e; font-family: Georgia, serif;">✨ New Career Application — M.shaies</h2>
          <p style="margin: 0 0 18px; color: #57534e; font-size: 14px;">A candidate has applied on <strong>mshaiesfragrances.com/careers</strong>. Full details are also saved inside your Admin Panel → Jobs & Careers.</p>
          <table style="width: 100%; border-collapse: collapse; font-size: 13px; background: #ffffff; border-radius: 10px; overflow: hidden; border: 1px solid #e8e2d5;">
            <tr><td style="padding: 10px 14px; border-bottom: 1px solid #e8e2d5; font-weight: bold; width: 34%;">Position</td><td style="padding: 10px 14px; border-bottom: 1px solid #e8e2d5;"><strong>${cleanPosition}</strong></td></tr>
            <tr><td style="padding: 10px 14px; border-bottom: 1px solid #e8e2d5; font-weight: bold;">Candidate Name</td><td style="padding: 10px 14px; border-bottom: 1px solid #e8e2d5;">${cleanName}</td></tr>
            <tr><td style="padding: 10px 14px; border-bottom: 1px solid #e8e2d5; font-weight: bold;">WhatsApp / Phone</td><td style="padding: 10px 14px; border-bottom: 1px solid #e8e2d5;">${cleanPhone} &nbsp;<a href="${waUrl}" style="display:inline-block;padding:3px 10px;background:#25d366;color:#fff;text-decoration:none;border-radius:6px;font-size:11px;font-weight:bold;">Chat on WhatsApp</a></td></tr>
            <tr><td style="padding: 10px 14px; border-bottom: 1px solid #e8e2d5; font-weight: bold;">Email</td><td style="padding: 10px 14px; border-bottom: 1px solid #e8e2d5;"><a href="mailto:${emailCheck.normalized}">${emailCheck.normalized}</a></td></tr>
            <tr><td style="padding: 10px 14px; border-bottom: 1px solid #e8e2d5; font-weight: bold;">CV / Portfolio Link</td><td style="padding: 10px 14px; border-bottom: 1px solid #e8e2d5;">${safeCvHref ? `<a href="${safeCvHref}" target="_blank" style="color:#b45309;font-weight:bold;">Open CV / Resume ↗</a>` : cleanCvLink || "Not provided"}</td></tr>
            <tr><td style="padding: 10px 14px; font-weight: bold; vertical-align: top;">Cover Note</td><td style="padding: 10px 14px; white-space: pre-wrap;">${cleanCoverNote || "Not provided"}</td></tr>
          </table>
          <div style="margin-top: 18px; text-align: center;">
            <a href="https://www.mshaiesfragrances.com/admin?tab=jobs" style="display:inline-block;padding:10px 22px;background:#12100e;color:#d4af37;text-decoration:none;border-radius:24px;font-size:12px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;">Open Admin Applicants Inbox →</a>
          </div>
        </div>
      `;
      await sendEmailMessage({
        to: adminTo,
        subject: `✨ New Career Application: ${cleanPosition} — ${cleanName}`,
        html,
      });
    } catch (emailErr) {
      console.warn("[submitJobApplicationServerFn] Admin notification email error:", emailErr);
    }

    return { success: true, applicationId: newApplication.id };
  });

export const getJobApplicationsServerFn = createServerFn({ method: "POST" })
  .validator(z.object({ authToken: z.string().optional() }))
  .handler(async ({ data }) => {
    const auth = await verifyAdminSession(data.authToken);
    if (!auth.valid) {
      return { success: false, error: auth.error || "Unauthorized admin access." };
    }
    const applications = await readApplicationsFromSupabase();
    return { success: true, applications };
  });

function escapeHtml(text: string): string {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function generateShortlistInterviewEmailHtml(app: StoredJobApplication): string {
  const safeName = escapeHtml(app.name);
  const safePosition = escapeHtml(app.position);
  const waConfirmUrl = `https://wa.me/923390001829?text=${encodeURIComponent(
    `Assalam-o-Alaikum M.shaies Team! My name is ${app.name}. I received the interview shortlist email for the ${app.position} role and would like to confirm my availability.`
  )}`;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Shortlisted for Interview — M.shaies Fragrances</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f7f5f0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1c1917;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f7f5f0; padding: 30px 10px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; border: 1px solid #d4af37; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.06);">
          <tr>
            <td style="background-color: #12100e; padding: 32px 30px; text-align: center; border-bottom: 3px solid #d4af37;">
              <h1 style="margin: 0; font-family: Georgia, serif; font-size: 26px; letter-spacing: 3px; color: #f5eedc; text-transform: uppercase;">M.SHAIES</h1>
              <p style="margin: 6px 0 0; font-size: 11px; letter-spacing: 2px; color: #d4af37; text-transform: uppercase;">Haute Parfumerie · Careers &amp; Talent</p>
              <div style="margin-top: 16px; display: inline-block; padding: 5px 16px; background-color: rgba(212,175,55,0.16); border: 1px solid #d4af37; border-radius: 20px;">
                <span style="font-size: 11px; font-weight: bold; letter-spacing: 1px; color: #d4af37; text-transform: uppercase;">Interview Shortlist Invitation</span>
              </div>
            </td>
          </tr>

          <tr>
            <td style="padding: 30px 30px 20px;">
              <h2 style="margin: 0 0 12px; font-family: Georgia, serif; font-size: 21px; color: #111;">
                Assalam-o-Alaikum, ${safeName}!
              </h2>
              <p style="margin: 0 0 14px; font-size: 14px; line-height: 1.7; color: #44403c;">
                Congratulations! We are pleased to inform you that your application for the <strong style="color: #111;">${safePosition}</strong> position at <strong>M.shaies Fragrances</strong> has been <strong style="color: #15803d;">shortlisted for an interview</strong>.
              </p>
              <p style="margin: 0; font-size: 14px; line-height: 1.7; color: #57534e;">
                Our team was impressed with your profile and would love to speak with you about joining the Maison.
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding: 0 30px 24px;">
              <div style="background-color: #faf7f2; border: 1px solid #e8e2d5; border-radius: 12px; padding: 18px 20px;">
                <p style="margin: 0 0 8px; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #b45309; font-weight: bold;">Next Steps</p>
                <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #292524;">
                  Our hiring team will reach out to you shortly via WhatsApp or Email to schedule your interview date and time. You can also reply directly to this email or message us on WhatsApp below to share your preferred availability.
                </p>
              </div>
            </td>
          </tr>

          <tr>
            <td align="center" style="padding: 0 30px 32px;">
              <a href="${waConfirmUrl}" target="_blank" style="display: inline-block; padding: 13px 28px; background-color: #d4af37; color: #12100e; font-size: 12px; font-weight: bold; letter-spacing: 1.2px; text-transform: uppercase; text-decoration: none; border-radius: 30px; box-shadow: 0 4px 15px rgba(212,175,55,0.35);">
                Confirm Interview Availability on WhatsApp ↗
              </a>
            </td>
          </tr>

          <tr>
            <td style="background-color: #faf7f2; border-top: 1px solid #e8e2d5; padding: 22px 30px; text-align: center; font-size: 11px; color: #78716c; line-height: 1.6;">
              <p style="margin: 0 0 4px;"><strong>M.shaies Haute Parfumerie</strong> · Hiring Desk</p>
              <p style="margin: 0;">
                WhatsApp: <a href="https://wa.me/923390001829" style="color: #15803d; font-weight: bold; text-decoration: none;">+92 339 0001829</a> · Email: <a href="mailto:m.shaiesfragrances@gmail.com" style="color: #1c1917; text-decoration: none;">m.shaiesfragrances@gmail.com</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}

export const updateJobApplicationStatusServerFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      authToken: z.string().optional(),
      applicationId: z.string().min(1).max(120),
      status: z.enum(["New", "Reviewed", "Shortlisted", "Hired", "Rejected"]),
    })
  )
  .handler(async ({ data }) => {
    const auth = await verifyAdminSession(data.authToken);
    if (!auth.valid) {
      return { success: false, error: auth.error || "Unauthorized admin access." };
    }
    const user = auth.user?.email || "Staff Admin";
    const existing = await readApplicationsFromSupabase();
    let targetApp: StoredJobApplication | null = null;
    let previousStatus: StoredJobApplication["status"] | null = null;

    const next = existing.map((a) => {
      if (a.id === data.applicationId) {
        previousStatus = a.status;
        targetApp = { ...a, status: data.status };
        return targetApp;
      }
      return a;
    });
    if (!targetApp) {
      return { success: false, error: "Application not found." };
    }
    const saved = await persistApplicationsToSupabase(next, user);
    if (!saved.ok) {
      return { success: false, error: saved.error || "Failed to update application status." };
    }

    // Automatically email candidate when newly marked as Shortlisted
    let emailSent = false;
    let emailError: string | undefined;
    const updatedApp = targetApp as StoredJobApplication;

    if (
      data.status === "Shortlisted" &&
      previousStatus !== "Shortlisted" &&
      updatedApp.email &&
      updatedApp.email.includes("@")
    ) {
      try {
        const mailRes = await sendEmailMessage({
          to: updatedApp.email.trim(),
          subject: `✨ Congratulations! You're Shortlisted for an Interview — ${updatedApp.position} at M.shaies Fragrances`,
          html: generateShortlistInterviewEmailHtml(updatedApp),
        });
        emailSent = mailRes.sent;
        if (!mailRes.sent) {
          emailError = mailRes.error || "Failed to dispatch shortlist email.";
        }
        try {
          const client = getSupabaseAdmin();
          if (client) {
            await client.from("audit_logs").insert({
              id: `log-shortlist-${Date.now()}`,
              timestamp: new Date().toISOString(),
              action: mailRes.sent ? "Interview Shortlist Email Sent" : "Interview Shortlist Email Failed",
              category: "System",
              details: `Candidate ${updatedApp.name} (${updatedApp.email}) shortlisted for "${updatedApp.position}" — ${
                mailRes.sent ? `Email sent via ${mailRes.method}` : `Email error: ${emailError}`
              }`,
              user,
            });
          }
        } catch {}
      } catch (err: any) {
        emailError = err?.message || "Unexpected error while sending shortlist email.";
      }
    }

    return { success: true, applications: next, emailSent, emailError };
  });

export const deleteJobApplicationServerFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      authToken: z.string().optional(),
      applicationId: z.string().min(1).max(120),
    })
  )
  .handler(async ({ data }) => {
    const auth = await verifyAdminSession(data.authToken);
    if (!auth.valid) {
      return { success: false, error: auth.error || "Unauthorized admin access." };
    }
    const user = auth.user?.email || "Staff Admin";
    const existing = await readApplicationsFromSupabase();
    const next = existing.filter((a) => a.id !== data.applicationId);
    const saved = await persistApplicationsToSupabase(next, user);
    if (!saved.ok) {
      return { success: false, error: saved.error || "Failed to delete application." };
    }
    return { success: true, applications: next };
  });

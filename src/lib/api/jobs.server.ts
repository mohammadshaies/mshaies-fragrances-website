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

const JOBS_CONFIG_ID = "system-config-jobs";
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

    // 1. Increment applicantCount on matching job vacancy in Supabase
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

    // 2. Log application in Supabase audit_logs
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

    // 3. Notify Admin via email (non-blocking if email fails)
    try {
      const emailCfg = await getActiveEmailConfig();
      const adminTo = emailCfg.adminEmail || "m.shaiesfragrances@gmail.com";
      const html = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; background: #faf7f2; border: 1px solid #d4af37; border-radius: 12px;">
          <h2 style="margin: 0 0 8px; color: #12100e; font-family: Georgia, serif;">New Career Application — M.shaies</h2>
          <p style="margin: 0 0 16px; color: #57534e; font-size: 14px;">A candidate has submitted an application via <strong>mshaiesfragrances.com/careers</strong>.</p>
          <table style="width: 100%; border-collapse: collapse; font-size: 13px; background: #ffffff; border-radius: 8px; overflow: hidden;">
            <tr><td style="padding: 10px 14px; border-bottom: 1px solid #e8e2d5; font-weight: bold;">Position</td><td style="padding: 10px 14px; border-bottom: 1px solid #e8e2d5;">${cleanPosition}</td></tr>
            <tr><td style="padding: 10px 14px; border-bottom: 1px solid #e8e2d5; font-weight: bold;">Candidate Name</td><td style="padding: 10px 14px; border-bottom: 1px solid #e8e2d5;">${cleanName}</td></tr>
            <tr><td style="padding: 10px 14px; border-bottom: 1px solid #e8e2d5; font-weight: bold;">WhatsApp / Phone</td><td style="padding: 10px 14px; border-bottom: 1px solid #e8e2d5;">${cleanPhone}</td></tr>
            <tr><td style="padding: 10px 14px; border-bottom: 1px solid #e8e2d5; font-weight: bold;">Email</td><td style="padding: 10px 14px; border-bottom: 1px solid #e8e2d5;">${emailCheck.normalized}</td></tr>
            <tr><td style="padding: 10px 14px; border-bottom: 1px solid #e8e2d5; font-weight: bold;">CV / Portfolio Link</td><td style="padding: 10px 14px; border-bottom: 1px solid #e8e2d5;">${cleanCvLink || "Not provided"}</td></tr>
            <tr><td style="padding: 10px 14px; font-weight: bold; vertical-align: top;">Cover Note</td><td style="padding: 10px 14px; white-space: pre-wrap;">${cleanCoverNote || "Not provided"}</td></tr>
          </table>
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

    return { success: true };
  });

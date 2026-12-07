import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { db, schema, isDatabaseConfigured } from "../db/client.server";
import { getSupabaseAdmin, getSupabaseClient, isSupabaseConfigured, verifyAdminSession, uploadDataUriToSupabaseStorage } from "../supabase.server";
import { eq } from "drizzle-orm";
import { serverCache } from "../cache.server";

function mapSupabaseSettings(s: any) {
  return {
    announcementText: s.announcement_text ?? s.announcementText ?? "✨ Grand Inaugural Gift: Complimentary 3ml Pure Attar with orders above ₨ 5,000",
    announcementCode: s.announcement_code ?? s.announcementCode ?? "ROYALTY10",
    announcementActive: s.announcement_active ?? s.announcementActive ?? true,
    freeShippingThreshold: Number(s.free_shipping_threshold ?? s.freeShippingThreshold ?? 3000),
    standardShippingFee: Number(s.standard_shipping_fee ?? s.standardShippingFee ?? 400),
    expressShippingFee: Number(s.express_shipping_fee ?? s.expressShippingFee ?? 450),
    expressShippingActive: Boolean(s.express_shipping_active ?? s.expressShippingActive ?? true),
    lahoreLocalFee: Number(s.lahore_local_fee ?? s.lahoreLocalFee ?? 150),
    lahoreLocalActive: Boolean(s.lahore_local_active ?? s.lahoreLocalActive ?? true),
    codFee: Number(s.cod_fee ?? s.codFee ?? 0),
    freeShippingEnabled: Boolean(s.free_shipping_enabled ?? s.freeShippingEnabled ?? true),
    shippingEstimateDays: s.shipping_estimate_days ?? s.shippingEstimateDays ?? "2-4 Business Days Nationwide",
    whatsappNumber: s.whatsapp_number ?? s.whatsappNumber ?? "+923390001829",
    contactEmail: s.contact_email ?? s.contactEmail ?? "info@mshaies.com",
    instagramUrl: s.instagram_url ?? s.instagramUrl ?? "https://instagram.com/mshaiesfragrances",
    facebookUrl: s.facebook_url ?? s.facebookUrl ?? "https://facebook.com/mshaiesfragrances",
    tiktokUrl: s.tiktok_url ?? s.tiktokUrl ?? "https://tiktok.com/@mshaiesfragrances",
    autoLockMinutes: Number(s.auto_lock_minutes ?? s.autoLockMinutes ?? 15),
    adminPin: s.admin_pin ?? s.adminPin ?? "7860",
    paymentAccountTitle: s.payment_account_title ?? s.paymentAccountTitle ?? "Muhammad Shees",
    paymentAccountNumber: s.payment_account_number ?? s.paymentAccountNumber ?? "+92 3325568922",
    paymentAccountFormatted: s.payment_account_formatted ?? s.paymentAccountFormatted ?? "+92 3325568922",
    paymentWhatsapp: s.payment_whatsapp ?? s.paymentWhatsapp ?? "+923390001829",
    jazzcashActive: Boolean(s.jazzcash_active ?? s.jazzcashActive ?? true),
    easypaisaActive: Boolean(s.easypaisa_active ?? s.easypaisaActive ?? true),
    nayapayActive: Boolean(s.nayapay_active ?? s.nayapayActive ?? true),
    jazzcashTitle: s.jazzcash_title ?? s.jazzcashTitle ?? "Muhammad Shaies",
    jazzcashNumber: s.jazzcash_number ?? s.jazzcashNumber ?? "+92 3325568922",
    easypaisaTitle: s.easypaisa_title ?? s.easypaisaTitle ?? "Muhammad Shees",
    easypaisaNumber: s.easypaisa_number ?? s.easypaisaNumber ?? "+92 3325568922",
    nayapayTitle: s.nayapay_title ?? s.nayapayTitle ?? "Muhammad Shaies",
    nayapayNumber: s.nayapay_number ?? s.nayapayNumber ?? "+92 3325568922",
    heroBannerActive: s.hero_banner_active ?? s.heroBannerActive ?? true,
    heroBannerImage: s.hero_banner_image ?? s.heroBannerImage ?? "/product-box.jpg",
    heroBannerLink: s.hero_banner_link ?? s.heroBannerLink ?? "/shop",
    heroBannerAlt: s.hero_banner_alt ?? s.heroBannerAlt ?? "Maison Luxury Promotions",
    heroBannerAnimation: s.hero_banner_animation ?? s.heroBannerAnimation ?? "fadeIn",
    heroBannerTag: s.hero_banner_tag ?? s.heroBannerTag,
    heroBannerTitle: s.hero_banner_title ?? s.heroBannerTitle,
    heroBannerSubtitle: s.hero_banner_subtitle ?? s.heroBannerSubtitle,
    heroBannerButtonText: s.hero_banner_button_text ?? s.heroBannerButtonText,
    heroBannerCode: s.hero_banner_code ?? s.heroBannerCode,
    heroBannerDisplayMode: s.hero_banner_display_mode ?? s.heroBannerDisplayMode,
    heroBannerHeight: s.hero_banner_height ?? s.heroBannerHeight,
    heroBannerImageFit: s.hero_banner_image_fit ?? s.heroBannerImageFit,
    heroBannerBorderRadius: s.hero_banner_border_radius ?? s.heroBannerBorderRadius,
    heroBannerBorderStyle: s.hero_banner_border_style ?? s.heroBannerBorderStyle,
    heroBannerOverlayOpacity: s.hero_banner_overlay_opacity ?? s.heroBannerOverlayOpacity,
    heroBannerTextAlign: s.hero_banner_text_align ?? s.heroBannerTextAlign,
    heroBannerTheme: s.hero_banner_theme ?? s.heroBannerTheme,
    heroBannerPages: s.hero_banner_pages ?? s.heroBannerPages,
    heroBannerTransitionEffect: s.hero_banner_transition_effect ?? s.heroBannerTransitionEffect,
    heroBannerTransitionSpeed: s.hero_banner_transition_speed ?? s.heroBannerTransitionSpeed,
    heroBannerShimmer: s.hero_banner_shimmer ?? s.heroBannerShimmer,
    announcementTheme: s.announcement_theme ?? s.announcementTheme,
    announcementSpeed: s.announcement_speed ?? s.announcementSpeed,
    announcementDismissible: s.announcement_dismissible ?? s.announcementDismissible,
    flaconSizes: Array.isArray(s.flacon_sizes)
      ? s.flacon_sizes
      : (Array.isArray(s.flaconSizes) ? s.flaconSizes : undefined),
    promotionalSlides: Array.isArray(s.promotional_slides)
      ? s.promotional_slides
      : (Array.isArray(s.promotionalSlides) ? s.promotionalSlides : undefined),
    announcementItems: Array.isArray(s.announcement_items)
      ? s.announcement_items
      : (Array.isArray(s.announcementItems) ? s.announcementItems : undefined),
    metaPixelId: s.meta_pixel_id ?? s.metaPixelId ?? "",
    metaPixelEnabled: Boolean(s.meta_pixel_enabled ?? s.metaPixelEnabled ?? false),
    googleTagId: s.google_tag_id ?? s.googleTagId ?? "",
    googleTagEnabled: Boolean(s.google_tag_enabled ?? s.googleTagEnabled ?? false),
  };
}

async function enrichBannerConfig(client: any, mapped: any) {
  try {
    // Always use admin client if available to bypass RLS policies on audit_logs
    const queryClient = getSupabaseAdmin() || client;
    if (!queryClient) return;

    const { data: bannerLog } = await queryClient
      .from("audit_logs")
      .select("details")
      .eq("id", "system-config-banners")
      .maybeSingle();
    if (bannerLog?.details) {
      const parsed = JSON.parse(bannerLog.details);
      if (Array.isArray(parsed.promotionalSlides)) mapped.promotionalSlides = parsed.promotionalSlides;
      if (Array.isArray(parsed.announcementItems)) mapped.announcementItems = parsed.announcementItems;
      if (Array.isArray(parsed.flaconSizes)) mapped.flaconSizes = parsed.flaconSizes;
      if (parsed.heroBannerActive !== undefined) mapped.heroBannerActive = parsed.heroBannerActive;
      if (parsed.heroBannerTag !== undefined) mapped.heroBannerTag = parsed.heroBannerTag;
      if (parsed.heroBannerTitle !== undefined) mapped.heroBannerTitle = parsed.heroBannerTitle;
      if (parsed.heroBannerSubtitle !== undefined) mapped.heroBannerSubtitle = parsed.heroBannerSubtitle;
      if (parsed.heroBannerButtonText !== undefined) mapped.heroBannerButtonText = parsed.heroBannerButtonText;
      if (parsed.heroBannerCode !== undefined) mapped.heroBannerCode = parsed.heroBannerCode;
      if (parsed.heroBannerLink !== undefined) mapped.heroBannerLink = parsed.heroBannerLink;
      if (parsed.heroBannerImage !== undefined) mapped.heroBannerImage = parsed.heroBannerImage;
      if (parsed.heroBannerDisplayMode !== undefined) mapped.heroBannerDisplayMode = parsed.heroBannerDisplayMode;
      if (parsed.heroBannerHeight !== undefined) mapped.heroBannerHeight = parsed.heroBannerHeight;
      if (parsed.heroBannerImageFit !== undefined) mapped.heroBannerImageFit = parsed.heroBannerImageFit;
      if (parsed.heroBannerBorderRadius !== undefined) mapped.heroBannerBorderRadius = parsed.heroBannerBorderRadius;
      if (parsed.heroBannerBorderStyle !== undefined) mapped.heroBannerBorderStyle = parsed.heroBannerBorderStyle;
      if (parsed.heroBannerOverlayOpacity !== undefined) mapped.heroBannerOverlayOpacity = parsed.heroBannerOverlayOpacity;
      if (parsed.heroBannerTextAlign !== undefined) mapped.heroBannerTextAlign = parsed.heroBannerTextAlign;
      if (parsed.heroBannerTheme !== undefined) mapped.heroBannerTheme = parsed.heroBannerTheme;
      if (parsed.heroBannerPages !== undefined) mapped.heroBannerPages = parsed.heroBannerPages;
      if (parsed.heroBannerTransitionEffect !== undefined) mapped.heroBannerTransitionEffect = parsed.heroBannerTransitionEffect;
      if (parsed.heroBannerTransitionSpeed !== undefined) mapped.heroBannerTransitionSpeed = parsed.heroBannerTransitionSpeed;
      if (parsed.heroBannerShimmer !== undefined) mapped.heroBannerShimmer = parsed.heroBannerShimmer;
      if (parsed.announcementBackgroundImage !== undefined) mapped.announcementBackgroundImage = parsed.announcementBackgroundImage;
      if (parsed.announcementTheme !== undefined) mapped.announcementTheme = parsed.announcementTheme;
      if (parsed.announcementSpeed !== undefined) mapped.announcementSpeed = parsed.announcementSpeed;
      if (parsed.announcementDismissible !== undefined) mapped.announcementDismissible = parsed.announcementDismissible;
      if (parsed.metaPixelId !== undefined) mapped.metaPixelId = parsed.metaPixelId;
      if (parsed.metaPixelEnabled !== undefined) mapped.metaPixelEnabled = parsed.metaPixelEnabled;
      if (parsed.googleTagId !== undefined) mapped.googleTagId = parsed.googleTagId;
      if (parsed.googleTagEnabled !== undefined) mapped.googleTagEnabled = parsed.googleTagEnabled;
      if (parsed.paymentAccountTitle !== undefined) mapped.paymentAccountTitle = parsed.paymentAccountTitle;
      if (parsed.paymentAccountNumber !== undefined) mapped.paymentAccountNumber = parsed.paymentAccountNumber;
      if (parsed.paymentAccountFormatted !== undefined) mapped.paymentAccountFormatted = parsed.paymentAccountFormatted;
      if (parsed.paymentWhatsapp !== undefined) mapped.paymentWhatsapp = parsed.paymentWhatsapp;
      if (parsed.jazzcashActive !== undefined) mapped.jazzcashActive = parsed.jazzcashActive;
      if (parsed.easypaisaActive !== undefined) mapped.easypaisaActive = parsed.easypaisaActive;
      if (parsed.nayapayActive !== undefined) mapped.nayapayActive = parsed.nayapayActive;
      if (parsed.jazzcashTitle !== undefined) mapped.jazzcashTitle = parsed.jazzcashTitle;
      if (parsed.jazzcashNumber !== undefined) mapped.jazzcashNumber = parsed.jazzcashNumber;
      if (parsed.easypaisaTitle !== undefined) mapped.easypaisaTitle = parsed.easypaisaTitle;
      if (parsed.easypaisaNumber !== undefined) mapped.easypaisaNumber = parsed.easypaisaNumber;
      if (parsed.nayapayTitle !== undefined) mapped.nayapayTitle = parsed.nayapayTitle;
      if (parsed.nayapayNumber !== undefined) mapped.nayapayNumber = parsed.nayapayNumber;
    }
  } catch (err) {
    // Ignore
  }
}

export const getPublicSettingsServerFn = createServerFn({ method: "GET" })
  .handler(async () => {
    return serverCache.getOrSet(
      "settings:public",
      async () => {
        if (isSupabaseConfigured()) {
          try {
            const client = getSupabaseAdmin() || getSupabaseClient();
            if (client) {
              const { data, error } = await client.from("store_settings").select("*").limit(1).maybeSingle();
              if (!error && data) {
                const mapped = mapSupabaseSettings(data);
                await enrichBannerConfig(client, mapped);
                const { adminPin, ...publicSettings } = mapped;
                return {
                  success: true,
                  settings: publicSettings,
                  source: "supabase",
                };
              }
            }
          } catch (err) {
            console.warn("[getPublicSettingsServerFn] Supabase settings error:", err);
          }
        }

        if (isDatabaseConfigured() && db) {
          try {
            const rows = await db.select().from(schema.storeSettings).limit(1);
            if (rows.length > 0) {
              const mapped = mapSupabaseSettings(rows[0]);
              const { adminPin, ...publicSettings } = mapped;
              return {
                success: true,
                settings: publicSettings,
                source: "database",
              };
            }
          } catch (err) {
            console.warn("[getPublicSettingsServerFn] DB read failed:", err);
          }
        }

        return {
          success: true,
          settings: null,
          source: "none",
        };
      },
      60,
      ["settings"]
    );
  });

export const getAdminSettingsServerFn = createServerFn({ method: "POST" })
  .validator(z.object({ authToken: z.string().optional() }))
  .handler(async ({ data }) => {
    const auth = await verifyAdminSession(data.authToken);
    if (!auth.valid) {
      return { success: false, error: auth.error || "Unauthorized admin access." };
    }

    if (isSupabaseConfigured()) {
      try {
        const client = getSupabaseAdmin() || getSupabaseClient();
        if (client) {
          const { data: s, error } = await client.from("store_settings").select("*").limit(1).maybeSingle();
          if (!error && s) {
            const mapped = mapSupabaseSettings(s);
            await enrichBannerConfig(client, mapped);
            return { success: true, settings: mapped, source: "supabase" };
          }
        }
      } catch (err) {
        console.warn("[getAdminSettingsServerFn] Supabase error:", err);
      }
    }

    if (isDatabaseConfigured() && db) {
      try {
        const rows = await db.select().from(schema.storeSettings).limit(1);
        if (rows.length > 0) {
          return { success: true, settings: mapSupabaseSettings(rows[0]), source: "database" };
        }
      } catch (err: any) {
        return { success: false, error: err?.message || "Failed to fetch settings." };
      }
    }

    return { success: true, settings: null, source: "none" };
  });

export const updateSettingsServerFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      authToken: z.string().optional(),
      settings: z.record(z.any()),
    })
  )
  .handler(async ({ data }) => {
    const auth = await verifyAdminSession(data.authToken);
    if (!auth.valid) {
      return { success: false, error: auth.error || "Unauthorized admin action." };
    }

    const { geminiApiKey, ...safeSettings } = data.settings;

    // Automatically offload any Base64 banner or announcement images to Supabase Storage CDN
    if (typeof safeSettings.heroBannerImage === "string" && safeSettings.heroBannerImage.startsWith("data:image/")) {
      safeSettings.heroBannerImage = await uploadDataUriToSupabaseStorage(
        safeSettings.heroBannerImage,
        "banners/hero-banner"
      );
    }
    if (
      typeof safeSettings.announcementBackgroundImage === "string" &&
      safeSettings.announcementBackgroundImage.startsWith("data:image/")
    ) {
      safeSettings.announcementBackgroundImage = await uploadDataUriToSupabaseStorage(
        safeSettings.announcementBackgroundImage,
        "banners/announcement-bg"
      );
    }
    if (Array.isArray(safeSettings.promotionalSlides)) {
      for (let i = 0; i < safeSettings.promotionalSlides.length; i++) {
        const s = safeSettings.promotionalSlides[i];
        if (s && typeof s.imageUrl === "string" && s.imageUrl.startsWith("data:image/")) {
          s.imageUrl = await uploadDataUriToSupabaseStorage(s.imageUrl, `banners/slide-${i}`);
        }
      }
    }
    if (Array.isArray(safeSettings.announcementItems)) {
      for (let i = 0; i < safeSettings.announcementItems.length; i++) {
        const item = safeSettings.announcementItems[i];
        if (item && typeof item.imageUrl === "string" && item.imageUrl.startsWith("data:image/")) {
          item.imageUrl = await uploadDataUriToSupabaseStorage(item.imageUrl, `banners/ticker-${i}`);
        }
      }
    }

    const supabasePayload: any = {
      id: "default",
      updated_at: new Date().toISOString(),
    };
    if (safeSettings.announcementText !== undefined) supabasePayload.announcement_text = safeSettings.announcementText;
    if (safeSettings.announcementCode !== undefined) supabasePayload.announcement_code = safeSettings.announcementCode;
    if (safeSettings.announcementActive !== undefined) supabasePayload.announcement_active = safeSettings.announcementActive;
    if (safeSettings.freeShippingThreshold !== undefined) supabasePayload.free_shipping_threshold = safeSettings.freeShippingThreshold;
    if (safeSettings.standardShippingFee !== undefined) supabasePayload.standard_shipping_fee = safeSettings.standardShippingFee;
    if (safeSettings.expressShippingFee !== undefined) supabasePayload.express_shipping_fee = safeSettings.expressShippingFee;
    if (safeSettings.expressShippingActive !== undefined) supabasePayload.express_shipping_active = safeSettings.expressShippingActive;
    if (safeSettings.lahoreLocalFee !== undefined) supabasePayload.lahore_local_fee = safeSettings.lahoreLocalFee;
    if (safeSettings.lahoreLocalActive !== undefined) supabasePayload.lahore_local_active = safeSettings.lahoreLocalActive;
    if (safeSettings.codFee !== undefined) supabasePayload.cod_fee = safeSettings.codFee;
    if (safeSettings.freeShippingEnabled !== undefined) supabasePayload.free_shipping_enabled = safeSettings.freeShippingEnabled;
    if (safeSettings.shippingEstimateDays !== undefined) supabasePayload.shipping_estimate_days = safeSettings.shippingEstimateDays;
    if (safeSettings.courierPartners !== undefined) supabasePayload.courier_partners = safeSettings.courierPartners;
    if (safeSettings.whatsappNumber !== undefined) supabasePayload.whatsapp_number = safeSettings.whatsappNumber;
    if (safeSettings.contactEmail !== undefined) supabasePayload.contact_email = safeSettings.contactEmail;
    if (safeSettings.instagramUrl !== undefined) supabasePayload.instagram_url = safeSettings.instagramUrl;
    if (safeSettings.facebookUrl !== undefined) supabasePayload.facebook_url = safeSettings.facebookUrl;
    if (safeSettings.tiktokUrl !== undefined) supabasePayload.tiktok_url = safeSettings.tiktokUrl;
    if (safeSettings.autoLockMinutes !== undefined) supabasePayload.auto_lock_minutes = safeSettings.autoLockMinutes;
    if (safeSettings.adminPin !== undefined) supabasePayload.admin_pin = safeSettings.adminPin;

    const bannerPayload: any = {
      promotionalSlides: safeSettings.promotionalSlides,
      announcementItems: safeSettings.announcementItems,
      flaconSizes: safeSettings.flaconSizes,
      heroBannerActive: safeSettings.heroBannerActive,
      heroBannerTag: safeSettings.heroBannerTag,
      heroBannerTitle: safeSettings.heroBannerTitle,
      heroBannerSubtitle: safeSettings.heroBannerSubtitle,
      heroBannerButtonText: safeSettings.heroBannerButtonText,
      heroBannerCode: safeSettings.heroBannerCode,
      heroBannerLink: safeSettings.heroBannerLink,
      heroBannerImage: safeSettings.heroBannerImage,
      heroBannerDisplayMode: safeSettings.heroBannerDisplayMode,
      heroBannerHeight: safeSettings.heroBannerHeight,
      heroBannerImageFit: safeSettings.heroBannerImageFit,
      heroBannerBorderRadius: safeSettings.heroBannerBorderRadius,
      heroBannerBorderStyle: safeSettings.heroBannerBorderStyle,
      heroBannerOverlayOpacity: safeSettings.heroBannerOverlayOpacity,
      heroBannerTextAlign: safeSettings.heroBannerTextAlign,
      heroBannerTheme: safeSettings.heroBannerTheme,
      heroBannerPages: safeSettings.heroBannerPages,
      heroBannerTransitionEffect: safeSettings.heroBannerTransitionEffect,
      heroBannerTransitionSpeed: safeSettings.heroBannerTransitionSpeed,
      heroBannerShimmer: safeSettings.heroBannerShimmer,
      announcementBackgroundImage: safeSettings.announcementBackgroundImage,
      announcementTheme: safeSettings.announcementTheme,
      announcementSpeed: safeSettings.announcementSpeed,
      announcementDismissible: safeSettings.announcementDismissible,
      metaPixelId: safeSettings.metaPixelId,
      metaPixelEnabled: safeSettings.metaPixelEnabled,
      googleTagId: safeSettings.googleTagId,
      googleTagEnabled: safeSettings.googleTagEnabled,
      paymentAccountTitle: safeSettings.paymentAccountTitle,
      paymentAccountNumber: safeSettings.paymentAccountNumber,
      paymentAccountFormatted: safeSettings.paymentAccountFormatted,
      paymentWhatsapp: safeSettings.paymentWhatsapp,
      jazzcashActive: safeSettings.jazzcashActive,
      easypaisaActive: safeSettings.easypaisaActive,
      nayapayActive: safeSettings.nayapayActive,
      jazzcashTitle: safeSettings.jazzcashTitle,
      jazzcashNumber: safeSettings.jazzcashNumber,
      easypaisaTitle: safeSettings.easypaisaTitle,
      easypaisaNumber: safeSettings.easypaisaNumber,
      nayapayTitle: safeSettings.nayapayTitle,
      nayapayNumber: safeSettings.nayapayNumber,
    };

    const hasBannerUpdates = Object.values(bannerPayload).some((v) => v !== undefined);

    if (isSupabaseConfigured()) {
      try {
        const client = getSupabaseAdmin() || getSupabaseClient();
        if (client) {
          const { error: upsertErr } = await client.from("store_settings").upsert(supabasePayload);
          if (upsertErr) {
            console.warn("[updateSettingsServerFn] Supabase store_settings upsert error:", upsertErr);
            return { success: false, error: `Failed to save store settings to database: ${upsertErr.message}` };
          }

          if (hasBannerUpdates) {
            let existingBannerData: Record<string, any> = {};
            try {
              const { data: existingLog } = await client
                .from("audit_logs")
                .select("details")
                .eq("id", "system-config-banners")
                .maybeSingle();
              if (existingLog?.details) {
                existingBannerData = JSON.parse(existingLog.details);
              }
            } catch (err) {
              console.warn("[updateSettingsServerFn] Could not read existing banner log:", err);
            }

            const definedBannerUpdates = Object.fromEntries(
              Object.entries(bannerPayload).filter(([_, v]) => v !== undefined)
            );

            const mergedBannerData = {
              ...existingBannerData,
              ...definedBannerUpdates,
            };

            const { error: bannerUpsertErr } = await client.from("audit_logs").upsert({
              id: "system-config-banners",
              timestamp: new Date().toISOString(),
              action: "BANNER_CONFIG_SYNC",
              category: "Settings",
              details: JSON.stringify(mergedBannerData),
              user: auth.user?.email || "Admin",
            });
            if (bannerUpsertErr) {
              console.warn("[updateSettingsServerFn] Banner config upsert failed:", bannerUpsertErr);
              return { success: false, error: `Failed to save banner/payment config to database: ${bannerUpsertErr.message}` };
            }
          }

          await client.from("audit_logs").insert({
            id: `log-${Date.now()}`,
            timestamp: new Date().toISOString(),
            action: "Settings Updated",
            category: "Settings",
            details: "Store parameters, shipping rates, and banner configurations updated in Supabase.",
            user: auth.user?.email || "Admin",
          });
        }
      } catch (err: any) {
        console.warn("[updateSettingsServerFn] Supabase settings update error:", err);
        return { success: false, error: err?.message || "Failed to persist settings to Supabase." };
      }
    }

    if (isDatabaseConfigured() && db) {
      try {
        const drizzlePayload: any = { id: "default", updatedAt: new Date() };
        if (safeSettings.announcementText !== undefined) drizzlePayload.announcementText = safeSettings.announcementText;
        if (safeSettings.announcementCode !== undefined) drizzlePayload.announcementCode = safeSettings.announcementCode;
        if (safeSettings.announcementActive !== undefined) drizzlePayload.announcementActive = safeSettings.announcementActive;
        if (safeSettings.freeShippingThreshold !== undefined) drizzlePayload.freeShippingThreshold = safeSettings.freeShippingThreshold;
        if (safeSettings.standardShippingFee !== undefined) drizzlePayload.standardShippingFee = safeSettings.standardShippingFee;
        if (safeSettings.expressShippingFee !== undefined) drizzlePayload.expressShippingFee = safeSettings.expressShippingFee;
        if (safeSettings.expressShippingActive !== undefined) drizzlePayload.expressShippingActive = safeSettings.expressShippingActive;
        if (safeSettings.lahoreLocalFee !== undefined) drizzlePayload.lahoreLocalFee = safeSettings.lahoreLocalFee;
        if (safeSettings.lahoreLocalActive !== undefined) drizzlePayload.lahoreLocalActive = safeSettings.lahoreLocalActive;
        if (safeSettings.codFee !== undefined) drizzlePayload.codFee = safeSettings.codFee;
        if (safeSettings.freeShippingEnabled !== undefined) drizzlePayload.freeShippingEnabled = safeSettings.freeShippingEnabled;
        if (safeSettings.shippingEstimateDays !== undefined) drizzlePayload.shippingEstimateDays = safeSettings.shippingEstimateDays;
        if (safeSettings.courierPartners !== undefined) drizzlePayload.courierPartners = safeSettings.courierPartners;
        if (safeSettings.whatsappNumber !== undefined) drizzlePayload.whatsappNumber = safeSettings.whatsappNumber;
        if (safeSettings.contactEmail !== undefined) drizzlePayload.contactEmail = safeSettings.contactEmail;
        if (safeSettings.instagramUrl !== undefined) drizzlePayload.instagramUrl = safeSettings.instagramUrl;
        if (safeSettings.facebookUrl !== undefined) drizzlePayload.facebookUrl = safeSettings.facebookUrl;
        if (safeSettings.tiktokUrl !== undefined) drizzlePayload.tiktokUrl = safeSettings.tiktokUrl;
        if (safeSettings.autoLockMinutes !== undefined) drizzlePayload.autoLockMinutes = safeSettings.autoLockMinutes;
        if (safeSettings.adminPin !== undefined) drizzlePayload.adminPin = safeSettings.adminPin;

        await db
          .insert(schema.storeSettings)
          .values(drizzlePayload)
          .onConflictDoUpdate({
            target: schema.storeSettings.id,
            set: drizzlePayload,
          });
      } catch (err) {
        console.warn("[updateSettingsServerFn] DB update error:", err);
      }
    }

    serverCache.invalidateTags("settings");
    serverCache.invalidateKey("settings:public");
    return { success: true };
  });

const CATEGORIES_CONFIG_ID = "system-config-categories";
const CRM_NOTES_CONFIG_ID = "system-config-crm-notes";

export const getCategoriesServerFn = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const categories = await serverCache.getOrSet(
      "public:categories",
      async () => {
        if (!isSupabaseConfigured()) return null as string[] | null;
        const client = getSupabaseAdmin() || getSupabaseClient();
        if (!client) return null as string[] | null;
        const { data } = await client
          .from("audit_logs")
          .select("details")
          .eq("id", CATEGORIES_CONFIG_ID)
          .maybeSingle();
        if (data?.details) {
          const parsed = JSON.parse(data.details);
          if (Array.isArray(parsed?.categories)) return parsed.categories as string[];
          if (Array.isArray(parsed)) return parsed as string[];
        }
        return null as string[] | null;
      },
      60,
      ["categories"],
      30
    );
    return { success: true, categories };
  } catch {
    return { success: true, categories: null as string[] | null };
  }
});

export const saveCategoriesServerFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      authToken: z.string().optional(),
      categories: z.array(z.string().min(1).max(80)).min(1).max(100),
    })
  )
  .handler(async ({ data }) => {
    const auth = await verifyAdminSession(data.authToken);
    if (!auth.valid) {
      return { success: false, error: auth.error || "Unauthorized admin access." };
    }
    const cleanCategories = Array.from(new Set(data.categories.map((c) => c.trim()).filter(Boolean)));
    if (!cleanCategories.includes("All")) cleanCategories.unshift("All");

    if (!isSupabaseConfigured()) {
      return { success: false, error: "Supabase is not configured." };
    }
    const client = getSupabaseAdmin();
    if (!client) {
      return { success: false, error: "Supabase admin client unavailable." };
    }
    const { error } = await client.from("audit_logs").upsert({
      id: CATEGORIES_CONFIG_ID,
      timestamp: new Date().toISOString(),
      action: "CATEGORIES_CONFIG_SYNC",
      category: "Settings",
      details: JSON.stringify({ categories: cleanCategories }),
      user: auth.user?.email || "Admin",
    });
    if (error) {
      return { success: false, error: `Failed to save categories to database: ${error.message}` };
    }
    serverCache.invalidateTags("categories");
    serverCache.invalidateKey("public:categories");
    return { success: true, categories: cleanCategories };
  });

export const getCrmNotesServerFn = createServerFn({ method: "POST" })
  .validator(z.object({ authToken: z.string().optional() }))
  .handler(async ({ data }) => {
    const auth = await verifyAdminSession(data.authToken);
    if (!auth.valid) {
      return { success: false, error: auth.error || "Unauthorized admin access." };
    }
    if (!isSupabaseConfigured()) return { success: true, notes: {} as Record<string, string> };
    const client = getSupabaseAdmin();
    if (!client) return { success: true, notes: {} as Record<string, string> };
    try {
      const { data: row } = await client
        .from("audit_logs")
        .select("details")
        .eq("id", CRM_NOTES_CONFIG_ID)
        .maybeSingle();
      if (row?.details) {
        const parsed = JSON.parse(row.details);
        if (parsed && typeof parsed === "object") {
          return { success: true, notes: (parsed.notes || parsed) as Record<string, string> };
        }
      }
    } catch {}
    return { success: true, notes: {} as Record<string, string> };
  });

export const saveCrmNotesServerFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      authToken: z.string().optional(),
      notes: z.record(z.string().max(200), z.string().max(4000)),
    })
  )
  .handler(async ({ data }) => {
    const auth = await verifyAdminSession(data.authToken);
    if (!auth.valid) {
      return { success: false, error: auth.error || "Unauthorized admin access." };
    }
    if (!isSupabaseConfigured()) {
      return { success: false, error: "Supabase is not configured." };
    }
    const client = getSupabaseAdmin();
    if (!client) {
      return { success: false, error: "Supabase admin client unavailable." };
    }
    const { error } = await client.from("audit_logs").upsert({
      id: CRM_NOTES_CONFIG_ID,
      timestamp: new Date().toISOString(),
      action: "CRM_NOTES_SYNC",
      category: "Settings",
      details: JSON.stringify({ notes: data.notes }),
      user: auth.user?.email || "Admin",
    });
    if (error) {
      return { success: false, error: `Failed to save customer note to database: ${error.message}` };
    }
    return { success: true, notes: data.notes };
  });

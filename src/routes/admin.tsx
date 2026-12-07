import "@/lib/polyfill";
import { createFileRoute, Link } from "@tanstack/react-router";
import { 
  useProductsStore, 
  type Product, 
  type Coupon, 
  type Order, 
  DEFAULT_FLACON_SIZES, 
  type FlaconSizeOption, 
  getCustomSizeDetails,
  DEFAULT_PROMOTIONAL_SLIDES,
  type PromotionalSlide,
  DEFAULT_ANNOUNCEMENT_ITEMS,
  type AnnouncementItem,
  hasCustomHeroBannerGraphic,
} from "@/lib/products-store";
import { formatPKR } from "@/lib/cart-context";
import { useState, useEffect, useMemo, useRef } from "react";
import { 
  Package, 
  Tag, 
  Layers, 
  Receipt, 
  Plus, 
  Trash2, 
  Edit3, 
  AlertTriangle, 
  CheckCircle2, 
  RotateCcw,
  Sparkles,
  TrendingUp,
  DollarSign,
  Boxes,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  KeyRound,
  ArrowLeft,
  Percent,
  Download,
  Upload,
  MessageCircle,
  Truck,
  Smartphone,
  Calendar,
  Gift,
  Banknote,
  Check,
  Power,
  Sliders,
  Megaphone,
  Shield,
  Copy,
  Globe,
  Share2,
  Users,
  UserCheck,
  Search,
  MapPin,
  CreditCard,
  X,
  FileSpreadsheet,
  Settings as SettingsIcon,
  History,
  UploadCloud,
  ShieldAlert,
  Award,
  Mail,
  Briefcase,
  Clock,
  UserPlus,
  ExternalLink,
  Image as ImageIcon,
  BarChart3,
  PieChart,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  ArrowRight,
  Zap,
  Target,
  Flame,
  Droplets,
  Box,
  ShoppingBag,
  ShieldCheck,
  Loader2,
  Watch,
  Gem,
  ChevronUp,
  ChevronDown,
  Info,
  Printer,
} from "lucide-react";
import { toast } from "sonner";
import { printDeliveryLabel } from "@/lib/delivery-label";
import { adminLoginServerFn, verifyAdminStatusServerFn } from "@/lib/api/auth.server";
import { getCacheStatsServerFn, purgeServerCacheFn } from "@/lib/api/cache.server";
import { getEmailConfigServerFn, saveEmailConfigServerFn, testEmailServerFn } from "@/lib/api/email.server";
import { resendOrderNotificationServerFn } from "@/lib/api/orders.server";
import { getCrmNotesServerFn, saveCrmNotesServerFn } from "@/lib/api/settings.server";
import {
  getJobApplicationsServerFn,
  updateJobApplicationStatusServerFn,
  deleteJobApplicationServerFn,
  type StoredJobApplication,
} from "@/lib/api/jobs.server";
import type { JobPosting } from "@/lib/products-store";
import { PromotionalBanner } from "@/components/PromotionalBanner";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  Legend,
  CartesianGrid,
  AreaChart,
  Area,
} from "recharts";

export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Staff & Business Management Console — M.shaies" },
      { name: "robots", content: "noindex, nofollow" }
    ]
  }),
  component: AdminDashboard,
});

type TabType = "analytics" | "inventory" | "products" | "categories" | "orders" | "customers" | "shipping" | "coupons" | "banner" | "marketing" | "jobs" | "settings" | "audit";

const AUTH_SESSION_KEY = "mshaies_staff_auth_v2";

/**
 * Optimizes an uploaded image client-side to responsive web dimensions (max 1000px)
 * and exports as crisp WebP/JPEG data URL for storage and instant rendering.
 */
function compressImageFile(file: File, maxWidth = 900, maxHeight = 900, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") {
      reject(new Error("Window is not available"));
      return;
    }
    if (file.type === "image/svg+xml") {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new window.Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let { width, height } = img;

        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(e.target?.result as string);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        try {
          const dataUrl = canvas.toDataURL("image/webp", quality);
          resolve(dataUrl);
        } catch {
          const dataUrl = canvas.toDataURL("image/jpeg", quality);
          resolve(dataUrl);
        }
      };
      img.onerror = () => reject(new Error("Unable to decode selected image file."));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error("Unable to read selected image file."));
    reader.readAsDataURL(file);
  });
}

interface ProductGalleryManagerProps {
  images: string[];
  onChange: (images: string[]) => void;
  urlInput: string;
  setUrlInput: (val: string) => void;
}

function ProductGalleryManager({ images, onChange, urlInput, setUrlInput }: ProductGalleryManagerProps) {
  const currentImages = (images && images.length > 0) ? images : ["/product-box.jpg"];

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;

    const isDefaultPlaceholderOnly = currentImages.length === 1 && currentImages[0] === "/product-box.jpg";
    const baseImages = isDefaultPlaceholderOnly ? [] : currentImages;
    const remainingSlots = 5 - baseImages.length;
    if (remainingSlots <= 0) {
      toast.error("Maximum 5 photos reached for this product.");
      return;
    }

    const filesToProcess = files.slice(0, remainingSlots);
    toast.loading(`Processing ${filesToProcess.length} image(s)...`, { id: "gallery-upload" });

    try {
      const processedUrls: string[] = [];
      for (const file of filesToProcess) {
        const compressed = await compressImageFile(file);
        processedUrls.push(compressed);
      }
      const nextImages = [...baseImages, ...processedUrls];
      onChange(nextImages);
      toast.success(`Added ${processedUrls.length} photo(s) to gallery (${nextImages.length}/5)! Click Save below to store in database.`, { id: "gallery-upload" });
    } catch (err: any) {
      toast.error(err?.message || "Failed to process image file.", { id: "gallery-upload" });
    }
  };

  const handleAddUrl = () => {
    if (!urlInput.trim()) {
      toast.error("Please enter a valid image URL or path.");
      return;
    }
    const isDefaultPlaceholderOnly = currentImages.length === 1 && currentImages[0] === "/product-box.jpg";
    const baseImages = isDefaultPlaceholderOnly ? [] : currentImages;
    if (baseImages.length >= 5) {
      toast.error("Maximum 5 photos reached.");
      return;
    }
    onChange([...baseImages, urlInput.trim()]);
    setUrlInput("");
    toast.success("Added image to gallery!");
  };

  const handleAddPreset = (url: string) => {
    const isDefaultPlaceholderOnly = currentImages.length === 1 && currentImages[0] === "/product-box.jpg";
    const baseImages = isDefaultPlaceholderOnly ? [] : currentImages;
    if (baseImages.length >= 5) {
      toast.error("Maximum 5 photos reached.");
      return;
    }
    onChange([...baseImages, url]);
    toast.success("Added preset photo to gallery!");
  };

  const handleRemove = (index: number) => {
    if (currentImages.length <= 1) {
      toast.error("At least 1 product display image is required.");
      return;
    }
    const updated = currentImages.filter((_, idx) => idx !== index);
    onChange(updated);
    toast.success("Removed photo from gallery.");
  };

  const handleMakePrimary = (index: number) => {
    if (index === 0) return;
    const target = currentImages[index];
    const rest = currentImages.filter((_, idx) => idx !== index);
    onChange([target, ...rest]);
    toast.success("Set as Primary Display Image!");
  };

  return (
    <div className="sm:col-span-2 p-5 rounded-3xl border border-gold/40 bg-pearl/40 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-border/60">
        <div className="flex items-center gap-2">
          <ImageIcon className="size-4 text-gold-deep" />
          <h4 className="font-serif text-base font-bold text-ink">
            Product Multi-Image Gallery
          </h4>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-gold/20 text-gold-deep border border-gold/30">
            {currentImages.length} / 5 Photos
          </span>
          <span className="text-[11px] text-muted-foreground hidden sm:inline">
            (Slot #1 is Primary Store Thumbnail)
          </span>
        </div>
      </div>

      {/* Recommended Image Specifications & Guidelines Banner */}
      <div className="p-3.5 rounded-2xl bg-card border border-border/80 text-xs space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
          <Sparkles className="size-3.5 text-gold-deep" />
          <span>Recommended Image Specifications:</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px] text-muted-foreground">
          <div className="p-2 rounded-xl bg-pearl/50 border border-border/50">
            <strong className="text-ink block mb-0.5">📐 Resolution</strong>
            1000 × 1000 px (1:1 Square) or 1200 × 1500 px (Portrait). Min 800px.
          </div>
          <div className="p-2 rounded-xl bg-pearl/50 border border-border/50">
            <strong className="text-ink block mb-0.5">🎨 Formats</strong>
            .WebP, .PNG (transparent background recommended for flacons), .JPG
          </div>
          <div className="p-2 rounded-xl bg-pearl/50 border border-border/50">
            <strong className="text-ink block mb-0.5">⚡ File Size</strong>
            Max 5 MB each (auto-compressed client-side to fast WebP)
          </div>
        </div>
        <div className="pt-2 border-t border-border/40 text-[11px] text-muted-foreground flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-bold text-ink">Suggested 5 Angles:</span>
          <span className="bg-pearl px-2 py-0.5 rounded-md border border-border/60">1. Bottle Front Hero</span>
          <span className="bg-pearl px-2 py-0.5 rounded-md border border-border/60">2. Luxury Rigid Box</span>
          <span className="bg-pearl px-2 py-0.5 rounded-md border border-border/60">3. Crystal Cap / Atomizer</span>
          <span className="bg-pearl px-2 py-0.5 rounded-md border border-border/60">4. Raw Oud & Notes</span>
          <span className="bg-pearl px-2 py-0.5 rounded-md border border-border/60">5. Lifestyle Display</span>
        </div>
      </div>

      {/* Gallery Cards Grid (5 Slots) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {currentImages.map((imgUrl, idx) => (
          <div
            key={idx}
            className={`relative rounded-2xl border-2 p-2 bg-card flex flex-col items-center justify-between group shadow-xs transition-all ${
              idx === 0 ? "border-gold ring-2 ring-gold/30 bg-gradient-to-b from-card to-pearl/60" : "border-border/80 hover:border-gold/50"
            }`}
          >
            <div className="relative w-full h-24 rounded-xl overflow-hidden bg-pearl/50 grid place-items-center">
              <img src={imgUrl} alt={`Product view ${idx + 1}`} className="w-full h-full object-contain p-1" />
              <span className={`absolute top-1 left-1 text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                idx === 0 ? "bg-gold text-ink font-bold shadow-xs" : "bg-ink/80 text-pearl"
              }`}>
                {idx === 0 ? "★ Primary" : `#${idx + 1}`}
              </span>
              <button
                type="button"
                onClick={() => handleRemove(idx)}
                className="absolute top-1 right-1 size-5 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center opacity-85 hover:opacity-100 hover:scale-110 transition-all cursor-pointer text-xs"
                title="Remove photo"
              >
                ✕
              </button>
            </div>

            <div className="w-full pt-2 flex items-center justify-between text-[10px]">
              {idx === 0 ? (
                <span className="text-gold-deep font-bold mx-auto">Default Card</span>
              ) : (
                <button
                  type="button"
                  onClick={() => handleMakePrimary(idx)}
                  className="text-gold-deep hover:underline font-bold mx-auto cursor-pointer"
                >
                  Make Primary
                </button>
              )}
            </div>
          </div>
        ))}

        {/* Upload New Slot Card (if under 5) */}
        {currentImages.length < 5 && (
          <label className="border-2 border-dashed border-gold/60 hover:border-gold rounded-2xl h-32 flex flex-col items-center justify-center gap-1.5 p-3 text-center bg-pearl/30 hover:bg-pearl/60 transition-colors cursor-pointer group shadow-xs">
            <Upload className="size-5 text-gold-deep group-hover:scale-110 transition-transform" />
            <span className="text-[11px] font-bold text-ink uppercase tracking-wider">
              + Add Photo
            </span>
            <span className="text-[9px] text-muted-foreground">
              ({5 - currentImages.length} slot{5 - currentImages.length > 1 ? "s" : ""} left)
            </span>
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleUploadFiles}
            />
          </label>
        )}
      </div>

      {/* Manual URL or Preset Quick Buttons */}
      <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2 border-t border-border/50">
        <div className="flex-1 w-full flex items-center gap-2">
          <input
            type="text"
            placeholder="Or paste image URL (https://... or /product-box.jpg)"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            className="flex-1 px-3.5 py-2 rounded-xl border border-border bg-background text-xs font-mono text-ink focus:border-gold focus:outline-none"
          />
          <button
            type="button"
            onClick={handleAddUrl}
            disabled={currentImages.length >= 5}
            className="px-4 py-2 rounded-xl bg-gold text-ink font-bold text-xs uppercase tracking-wider hover:scale-[1.02] transition-transform disabled:opacity-50 cursor-pointer shrink-0 shadow-xs"
          >
            + Add URL
          </button>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Presets:</span>
          {[
            { label: "Box", url: "/product-box.jpg" },
            { label: "Rose", url: "/product-midnight-rose.png" },
            { label: "Gold", url: "/product-desert-gold.png" },
            { label: "Dark", url: "/product-dark.jpg" },
          ].map((preset) => (
            <button
              key={preset.url}
              type="button"
              disabled={currentImages.length >= 5}
              onClick={() => handleAddPreset(preset.url)}
              className="text-[10px] px-2.5 py-1 rounded-full border border-border bg-card text-muted-foreground hover:text-ink hover:border-gold/50 cursor-pointer disabled:opacity-50 transition-colors"
            >
              +{preset.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// INVENTORY ASSET HELPERS (Milliliters, Bottles, Watches, Packaging Boxes)
// ============================================================================
export function extractVolumeInMl(volumeStr?: string): number {
  if (!volumeStr) return 0;
  const str = volumeStr.toLowerCase();

  // If it's a timepiece case, return 0 ml
  if (str.includes("mm") || str.includes("watch") || str.includes("dial") || str.includes("case")) {
    return 0;
  }

  // Multi-unit match e.g. "5 x 3ml"
  const multiMatch = str.match(/(\d+)\s*x\s*(\d+)\s*ml/);
  if (multiMatch) {
    return parseInt(multiMatch[1], 10) * parseInt(multiMatch[2], 10);
  }

  // Standard ml match e.g. "12ml", "50 ml", "6 ml"
  const mlMatch = str.match(/(\d+(?:\.\d+)?)\s*ml/);
  if (mlMatch) {
    return parseFloat(mlMatch[1]);
  }

  return 0;
}

export function isWatchProduct(p: Product): boolean {
  const cat = (p.category || "").toLowerCase();
  const name = (p.name || "").toLowerCase();
  const vol = (p.volume || "").toLowerCase();
  return (
    cat.includes("watch") ||
    cat.includes("horology") ||
    name.includes("chrono") ||
    name.includes("watch") ||
    name.includes("automatic") ||
    vol.includes("mm")
  );
}

export type PackagingBox = {
  id: string;
  name: string;
  category: "attar" | "spray" | "watch" | "discovery" | "shipping";
  stock: number;
  suitableFor: string;
  material: string;
  minThreshold: number;
  image: string;
};

export const DEFAULT_PACKAGING_BOXES: PackagingBox[] = [
  {
    id: "box-attar-12ml",
    name: "Imperial Velvet 12ml Attar Coffret",
    category: "attar",
    stock: 145,
    suitableFor: "12ml Crystal Flacons (Oud Al-Jamil, Midnight Rose, etc.)",
    material: "Gold-embossed royal navy velvet with satin pull ribbon",
    minThreshold: 30,
    image: "/product-box.jpg",
  },
  {
    id: "box-attar-6ml",
    name: "Pocket Attar 6ml Rigid Gift Box",
    category: "attar",
    stock: 95,
    suitableFor: "6ml Pure Concentrated Attars & Pocket Oils",
    material: "Textured ivory hardbox with hot-stamped gold foil crest",
    minThreshold: 25,
    image: "/product-box.jpg",
  },
  {
    id: "box-spray-50ml",
    name: "Extrait De Parfum 50ml Magnetic Box",
    category: "spray",
    stock: 160,
    suitableFor: "50ml Luxury Extrait Spray Bottles (Desert Gold, etc.)",
    material: "Heavyweight black matte hardbox with magnetic clasp & high-density foam",
    minThreshold: 35,
    image: "/product-dark.jpg",
  },
  {
    id: "box-watch-leather",
    name: "Horology Piano-Lacquer Wood & Leather Case",
    category: "watch",
    stock: 40,
    suitableFor: "Luxury Chronographs & Horology Timepieces",
    material: "Handcrafted polished mahogany wood & cream leather pillow",
    minThreshold: 15,
    image: "/product-desert-gold.png",
  },
  {
    id: "box-discovery-slide",
    name: "Maison Discovery Set 3ml Slide Box",
    category: "discovery",
    stock: 85,
    suitableFor: "3ml Sample Flacons & 5-Vial Discovery Sets",
    material: "Drawer pull-out slide box with gold foil divider",
    minThreshold: 20,
    image: "/product-box.jpg",
  },
  {
    id: "box-shipping-outer",
    name: "M.shaies Tamper-Proof Outer Shipping Carton",
    category: "shipping",
    stock: 420,
    suitableFor: "All Customer Nationwide Shipments (TCS / Leopards / Riders)",
    material: "Corrugated 3-ply kraft with branded tape & wax seal verification sticker",
    minThreshold: 60,
    image: "/product-box.jpg",
  },
];

// ============================================================================
// EXECUTIVE SMART & ADVANCED ANALYTICS DASHBOARD COMPONENT
// ============================================================================
function AnalyticsDashboardView({
  orders,
  products,
  coupons,
  uniqueCustomers,
  setActiveTab,
}: {
  orders: Order[];
  products: Product[];
  coupons: Coupon[];
  uniqueCustomers: any[];
  setActiveTab: (tab: TabType) => void;
}) {
  const [timeRange, setTimeRange] = useState<"7d" | "30d" | "90d" | "ytd" | "all">("30d");
  const [hoveredPoint, setHoveredPoint] = useState<{
    displayDate: string;
    revenue: number;
    orders: number;
    x: number;
    y: number;
  } | null>(null);

  // 1. Time Filtering Logic
  const { currentOrders, previousOrders, label } = useMemo(() => {
    const now = new Date();
    let cutoff = new Date();
    let prevCutoff = new Date();

    if (timeRange === "7d") {
      cutoff.setDate(now.getDate() - 7);
      prevCutoff.setDate(now.getDate() - 14);
    } else if (timeRange === "30d") {
      cutoff.setDate(now.getDate() - 30);
      prevCutoff.setDate(now.getDate() - 60);
    } else if (timeRange === "90d") {
      cutoff.setDate(now.getDate() - 90);
      prevCutoff.setDate(now.getDate() - 180);
    } else if (timeRange === "ytd") {
      cutoff = new Date(now.getFullYear(), 0, 1);
      prevCutoff = new Date(now.getFullYear() - 1, 0, 1);
    } else {
      cutoff = new Date(2020, 0, 1);
      prevCutoff = new Date(2019, 0, 1);
    }

    const current = orders.filter((o) => {
      const d = new Date(o.date);
      return !isNaN(d.getTime()) ? d >= cutoff : true;
    });

    const previous = orders.filter((o) => {
      const d = new Date(o.date);
      return !isNaN(d.getTime()) ? d >= prevCutoff && d < cutoff : false;
    });

    return {
      currentOrders: current,
      previousOrders: previous,
      label:
        timeRange === "7d"
          ? "Last 7 Days"
          : timeRange === "30d"
          ? "Last 30 Days"
          : timeRange === "90d"
          ? "Last 90 Days"
          : timeRange === "ytd"
          ? "Year to Date"
          : "All Time",
    };
  }, [orders, timeRange]);

  // 2. Executive KPIs Calculation
  const totalRevenue = (currentOrders || []).reduce((acc, o) => acc + (o.total || 0), 0);
  const prevRevenue = (previousOrders || []).reduce((acc, o) => acc + (o.total || 0), 0);
  const revenueGrowth =
    prevRevenue > 0
      ? Math.round(((totalRevenue - prevRevenue) / prevRevenue) * 100)
      : totalRevenue > 0
      ? 100
      : 0;

  const totalOrders = (currentOrders || []).length;
  const prevOrdersCount = (previousOrders || []).length;
  const ordersGrowth =
    prevOrdersCount > 0
      ? Math.round(((totalOrders - prevOrdersCount) / prevOrdersCount) * 100)
      : totalOrders > 0
      ? 100
      : 0;

  const aov = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;
  const estimatedProfit = Math.round(totalRevenue * 0.65); // ~65% luxury fragrance gross margin

  const completedOrders = (currentOrders || []).filter(
    (o) => o.orderStatus === "Dispatched" || o.orderStatus === "Delivered"
  ).length;
  const fulfillmentRate =
    totalOrders > 0 ? Math.round((completedOrders / totalOrders) * 100) : 0;

  const repeatCount = (uniqueCustomers || []).filter((c) => (c.orderCount || 0) >= 2).length;
  const repeatRate =
    (uniqueCustomers || []).length > 0
      ? Math.round((repeatCount / uniqueCustomers.length) * 100)
      : 0;

  const giftWrappedCount = (currentOrders || []).filter((o) => o.isGiftWrapped).length;
  const giftWrapRate =
    totalOrders > 0 ? Math.round((giftWrappedCount / totalOrders) * 100) : 0;

  const totalUnitsSold = (currentOrders || []).reduce(
    (acc, o) => acc + (Array.isArray(o.items) ? o.items.reduce((s, i) => s + (i.qty || 1), 0) : 0),
    0
  );
  const avgItemsPerOrder =
    totalOrders > 0 ? (totalUnitsSold / totalOrders).toFixed(1) : "0";

  // 3. Daily Sales Velocity for SVG Chart
  const chartData = useMemo(() => {
    const daysCount = timeRange === "7d" ? 7 : 14;
    const points: { dateStr: string; displayDate: string; revenue: number; orders: number }[] = [];
    const dateMap = new Map<string, { revenue: number; orders: number }>();

    (currentOrders || []).forEach((o) => {
      const d = new Date(o.date);
      const key = !isNaN(d.getTime()) ? d.toISOString().split("T")[0] : (o.date || "").slice(0, 10);
      const existing = dateMap.get(key) || { revenue: 0, orders: 0 };
      existing.revenue += (o.total || 0);
      existing.orders += 1;
      dateMap.set(key, existing);
    });

    const today = new Date();
    for (let i = daysCount - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = d.toISOString().split("T")[0];
      const displayDate = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      const val = dateMap.get(key) || { revenue: 0, orders: 0 };
      points.push({
        dateStr: key,
        displayDate,
        revenue: val.revenue,
        orders: val.orders,
      });
    }

    // Chart correctly shows zero when no data exists for the selected period

    return points;
  }, [currentOrders, timeRange]);

  // SVG Chart Geometry
  const maxChartRevenue = Math.max(...chartData.map((d) => d.revenue), 10000);
  const svgWidth = 720;
  const svgHeight = 220;
  const paddingX = 40;
  const paddingY = 30;
  const usableWidth = svgWidth - paddingX * 2;
  const usableHeight = svgHeight - paddingY * 2;

  const pointsCoordinates = chartData.map((d, index) => {
    const divisor = Math.max(1, chartData.length - 1);
    const x = paddingX + (index / divisor) * usableWidth;
    const y = paddingY + usableHeight - (d.revenue / maxChartRevenue) * usableHeight;
    return { ...d, x, y };
  });

  const pathD = pointsCoordinates.reduce((acc, pt, index) => {
    if (index === 0) return `M ${pt.x} ${pt.y}`;
    const prev = pointsCoordinates[index - 1];
    const cp1x = prev.x + (pt.x - prev.x) / 2;
    const cp1y = prev.y;
    const cp2x = prev.x + (pt.x - prev.x) / 2;
    const cp2y = pt.y;
    return `${acc} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${pt.x} ${pt.y}`;
  }, "");

  const firstPt = pointsCoordinates[0] || { x: paddingX, y: svgHeight - paddingY };
  const lastPt = pointsCoordinates[pointsCoordinates.length - 1] || { x: svgWidth - paddingX, y: svgHeight - paddingY };
  const areaD = pointsCoordinates.length > 0
    ? `${pathD} L ${lastPt.x} ${svgHeight - paddingY} L ${firstPt.x} ${svgHeight - paddingY} Z`
    : "";

  // 4. Product Sales Breakdown & Leaderboard
  const productPerformance = useMemo(() => {
    const map = new Map<
      string,
      {
        product: Product;
        unitsSold: number;
        revenue: number;
      }
    >();

    (currentOrders || []).forEach((o) => {
      (Array.isArray(o.items) ? o.items : []).forEach((item) => {
        const prod = (products || []).find((p) => p.id === item.productId) || ({
          id: item.productId,
          name: item.name,
          price: item.price,
          category: "Attars",
          volume: item.volume || "12ml",
          stock: 12,
          image: item.image || "/product-box.jpg",
          notes: "Amber, Oud, Rose",
        } as Product);

        const existing = map.get(item.productId) || {
          product: prod,
          unitsSold: 0,
          revenue: 0,
        };
        existing.unitsSold += (item.qty || 1);
        existing.revenue += (item.price * (item.qty || 1));
        map.set(item.productId, existing);
      });
    });

    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [currentOrders, products]);

  // 5. Volume Breakdown (3ml, 6ml, 12ml, 50ml)
  const volumeBreakdown = useMemo(() => {
    const counts = {
      "3ml Discovery": { units: 0, revenue: 0 },
      "6ml Pocket": { units: 0, revenue: 0 },
      "12ml Crystal": { units: 0, revenue: 0 },
      "50ml Extrait": { units: 0, revenue: 0 },
      "Other": { units: 0, revenue: 0 },
    };

    (currentOrders || []).forEach((o) => {
      (Array.isArray(o.items) ? o.items : []).forEach((item) => {
        const vol = (item.volume || item.name || "").toLowerCase();
        let key: keyof typeof counts = "Other";
        if (vol.includes("3ml") || vol.includes("sample")) key = "3ml Discovery";
        else if (vol.includes("6ml")) key = "6ml Pocket";
        else if (vol.includes("12ml")) key = "12ml Crystal";
        else if (vol.includes("50ml")) key = "50ml Extrait";

        counts[key].units += (item.qty || 1);
        counts[key].revenue += (item.price * (item.qty || 1));
      });
    });

    return Object.entries(counts).map(([volLabel, data]) => ({
      label: volLabel,
      units: data.units,
      revenue: data.revenue,
      percentage: totalUnitsSold > 0 ? Math.round((data.units / totalUnitsSold) * 100) : 0,
    }));
  }, [currentOrders, totalUnitsSold]);

  // 6. Regional Pakistan Performance
  const cityMatrix = useMemo(() => {
    const map: Record<string, { orders: number; revenue: number; topCourier: string }> = {};
    (currentOrders || []).forEach((o) => {
      const city = o.city || "Other";
      if (!map[city]) map[city] = { orders: 0, revenue: 0, topCourier: o.courierName || "TCS Express" };
      map[city].orders += 1;
      map[city].revenue += (o.total || 0);
    });

    return Object.entries(map)
      .map(([city, data]) => ({
        city,
        orders: data.orders,
        revenue: data.revenue,
        aov: Math.round(data.revenue / Math.max(1, data.orders)),
        topCourier: data.topCourier,
        share: totalRevenue > 0 ? Math.round((data.revenue / totalRevenue) * 100) : 0,
      }))
      .sort((a, b) => b.revenue - a.revenue);
  }, [currentOrders, totalRevenue]);

  // 7. Payment Method & COD Settlement
  const paymentBreakdown = useMemo(() => {
    const map: Record<string, { count: number; revenue: number }> = {
      cod: { count: 0, revenue: 0 },
      jazzcash: { count: 0, revenue: 0 },
      easypaisa: { count: 0, revenue: 0 },
      nayapay: { count: 0, revenue: 0 },
      card: { count: 0, revenue: 0 },
    };

    (currentOrders || []).forEach((o) => {
      const method = (o.paymentMethod || "cod").toLowerCase();
      if (map[method]) {
        map[method].count += 1;
        map[method].revenue += (o.total || 0);
      } else {
        map.cod.count += 1;
        map.cod.revenue += (o.total || 0);
      }
    });

    const codTotal = map.cod.revenue;
    const digitalTotal = Math.max(0, totalRevenue - codTotal);

    return {
      methods: map,
      codTotal,
      digitalTotal,
      codPercent: totalRevenue > 0 ? Math.round((codTotal / totalRevenue) * 100) : 0,
      digitalPercent: totalRevenue > 0 ? Math.round((digitalTotal / totalRevenue) * 100) : 0,
    };
  }, [currentOrders, totalRevenue]);

  // 8. Sentry AI Predictive Stock Radar
  const stockForecast = useMemo(() => {
    return (products || []).map((p) => {
      const soldItem = productPerformance.find((item) => item.product.id === p.id);
      const unitsSold = soldItem ? soldItem.unitsSold : 0;
      const days = timeRange === "7d" ? 7 : timeRange === "30d" ? 30 : 60;
      const dailyVelocity = Math.max(0.1, unitsSold / days);
      const stockVal = p.stock || 0;
      const daysRemaining = stockVal > 0 ? Math.round(stockVal / dailyVelocity) : 0;

      let urgency: "critical" | "warning" | "healthy" | "out" = "healthy";
      if (stockVal <= 0) urgency = "out";
      else if (daysRemaining <= 14) urgency = "critical";
      else if (daysRemaining <= 30) urgency = "warning";

      return {
        product: p,
        stock: stockVal,
        unitsSold,
        dailyVelocity: dailyVelocity.toFixed(1),
        daysRemaining,
        urgency,
      };
    }).sort((a, b) => {
      const weight = { out: 0, critical: 1, warning: 2, healthy: 3 };
      return weight[a.urgency] - weight[b.urgency];
    });
  }, [products, productPerformance, timeRange]);

  // 9. Export Analytics CSV
  const handleExportAnalyticsCSV = () => {
    const headers = ["Metric / Fragrance", "Units Sold / Value", "Revenue (PKR)", "Category / City"];
    const rows = [
      ["Gross Revenue", "", totalRevenue.toString(), label],
      ["Total Orders", totalOrders.toString(), "", label],
      ["Average Order Value", "", aov.toString(), label],
      ["Estimated Gross Profit (~65%)", "", estimatedProfit.toString(), label],
      ["Repeat Customer Rate", `${repeatRate}%`, "", ""],
      ["Gift Wrap Attach Rate", `${giftWrapRate}%`, "", ""],
      ["--- TOP BESTSELLING FRAGRANCES ---", "", "", ""],
      ...productPerformance.slice(0, 10).map((item) => [
        `"${item.product.name}"`,
        item.unitsSold.toString(),
        item.revenue.toString(),
        item.product.category,
      ]),
      ["--- REGIONAL PAKISTAN SALES ---", "", "", ""],
      ...cityMatrix.map((c) => [
        `"${c.city}"`,
        c.orders.toString(),
        c.revenue.toString(),
        `AOV: ${c.aov}`,
      ]),
    ];

    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `mshaies-analytics-${timeRange}-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("M.shaies Executive Analytics CSV exported successfully!");
  };

  return (
    <div className="space-y-8">
      {/* 1. Header Toolbar with Time Filter & Report Export */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-3xl bg-card border border-border/80 shadow-sm">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="size-10 rounded-2xl bg-gold/15 border border-gold/40 grid place-items-center text-gold-deep">
              <TrendingUp className="size-5" />
            </div>
            <div>
              <h2 className="font-serif text-2xl text-ink font-bold flex items-center gap-2">
                Executive Intelligence & Analytics Hub
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Real-time sales velocity curves, flacon demand matrix, and predictive stock depletion.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Time Filter Pills */}
          <div className="flex items-center p-1 rounded-2xl bg-pearl border border-border/80 text-xs">
            {(
              [
                { id: "7d", label: "7 Days" },
                { id: "30d", label: "30 Days" },
                { id: "90d", label: "90 Days" },
                { id: "ytd", label: "YTD" },
                { id: "all", label: "All Time" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => setTimeRange(t.id)}
                className={`px-3 py-1.5 rounded-xl uppercase tracking-wider font-bold text-[11px] transition-all cursor-pointer ${
                  timeRange === t.id
                    ? "bg-ink text-gold shadow-xs scale-102"
                    : "text-muted-foreground hover:text-ink"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Export Report CSV Button */}
          <button
            onClick={handleExportAnalyticsCSV}
            className="px-4 py-2 rounded-2xl border border-gold/40 bg-card hover:bg-pearl text-ink font-semibold text-xs uppercase tracking-wider flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
          >
            <Download className="size-3.5 text-gold-deep" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 2. Executive Financial KPI Cards (6 Pillars) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {/* KPI 1: Gross Sales (GMV) */}
        <div className="p-5 rounded-3xl bg-card border border-border/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
              Gross Sales (GMV)
            </span>
            <div className="size-8 rounded-xl bg-emerald-500/10 grid place-items-center text-emerald-600">
              <DollarSign className="size-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="font-serif text-2xl font-bold text-ink leading-tight">
              {formatPKR(totalRevenue)}
            </p>
            <div className="flex items-center gap-1.5 mt-1.5 text-xs">
              <span
                className={`inline-flex items-center font-bold text-[11px] ${
                  revenueGrowth >= 0 ? "text-emerald-600" : "text-destructive"
                }`}
              >
                {revenueGrowth >= 0 ? (
                  <ArrowUpRight className="size-3.5 mr-0.5" />
                ) : (
                  <ArrowDownRight className="size-3.5 mr-0.5" />
                )}
                {Math.abs(revenueGrowth)}%
              </span>
              <span className="text-[10px] text-muted-foreground">vs prev window</span>
            </div>
          </div>
        </div>

        {/* KPI 2: Total Orders & Fulfillment */}
        <div className="p-5 rounded-3xl bg-card border border-border/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
              Net Orders Placed
            </span>
            <div className="size-8 rounded-xl bg-gold/15 grid place-items-center text-gold-deep">
              <Receipt className="size-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="font-serif text-2xl font-bold text-ink leading-tight">
              {totalOrders} <span className="text-xs font-sans text-muted-foreground font-normal">orders</span>
            </p>
            <div className="flex items-center gap-1.5 mt-1.5 text-xs">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700">
                {fulfillmentRate}% Fulfilled
              </span>
            </div>
          </div>
        </div>

        {/* KPI 3: Average Order Value (AOV) */}
        <div className="p-5 rounded-3xl bg-card border border-border/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
              Average Basket (AOV)
            </span>
            <div className="size-8 rounded-xl bg-pearl border border-gold/30 grid place-items-center text-gold-deep">
              <Target className="size-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="font-serif text-2xl font-bold text-ink leading-tight">
              {formatPKR(aov)}
            </p>
            <p className="text-[10px] text-muted-foreground mt-1.5 font-medium">
              {avgItemsPerOrder} bottles / order average
            </p>
          </div>
        </div>

        {/* KPI 4: Estimated Gross Profit (~65%) */}
        <div className="p-5 rounded-3xl bg-card border border-border/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
              Est. Gross Profit
            </span>
            <div className="size-8 rounded-xl bg-emerald-500/10 grid place-items-center text-emerald-600">
              <Zap className="size-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="font-serif text-2xl font-bold text-emerald-700 leading-tight">
              {formatPKR(estimatedProfit)}
            </p>
            <p className="text-[10px] text-muted-foreground mt-1.5 font-medium">
              ~65% Maison margin model
            </p>
          </div>
        </div>

        {/* KPI 5: Client Retention Rate */}
        <div className="p-5 rounded-3xl bg-card border border-border/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
              Repeat Buyer Rate
            </span>
            <div className="size-8 rounded-xl bg-purple-500/10 grid place-items-center text-purple-600">
              <Users className="size-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="font-serif text-2xl font-bold text-ink leading-tight">
              {repeatRate}%
            </p>
            <p className="text-[10px] text-muted-foreground mt-1.5 font-medium">
              {repeatCount} repeat of {uniqueCustomers.length} clients
            </p>
          </div>
        </div>

        {/* KPI 6: Wax-Sealed Gift Wrap Attach */}
        <div className="p-5 rounded-3xl bg-card border border-border/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
              Gift Wrap Attach
            </span>
            <div className="size-8 rounded-xl bg-amber-500/10 grid place-items-center text-amber-600">
              <Gift className="size-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="font-serif text-2xl font-bold text-ink leading-tight">
              {giftWrapRate}%
            </p>
            <p className="text-[10px] text-muted-foreground mt-1.5 font-medium">
              {giftWrappedCount} gift boxes (+{formatPKR(giftWrappedCount * 250)})
            </p>
          </div>
        </div>
      </div>

      {/* 3. Interactive Sales & Revenue Velocity Trendline (SVG Chart) */}
      <div className="p-6 rounded-3xl bg-card border border-border/80 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-border/60">
          <div>
            <h3 className="font-serif text-lg text-ink font-bold flex items-center gap-2">
              <span>Sales & Revenue Velocity Curve</span>
              <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-gold/15 text-gold-deep font-sans font-bold">
                {label}
              </span>
            </h3>
            <p className="text-xs text-muted-foreground">
              Hover over data points to inspect daily revenue spikes and transaction volume.
            </p>
            {totalOrders === 0 && (
              <p className="text-[11px] text-gold-deep font-medium mt-1">
                Zero baseline active — Real-time velocity curve will chart daily revenue as orders are placed.
              </p>
            )}
          </div>

          <div className="flex items-center gap-4 text-xs font-semibold">
            <div className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-gold" />
              <span>Gross Sales (PKR)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-ink/40" />
              <span>Order Volumes</span>
            </div>
          </div>
        </div>

        {/* SVG Curve Container */}
        <div className="relative w-full overflow-hidden pt-2">
          {hoveredPoint && (
            <div
              className="absolute pointer-events-none z-20 px-3 py-2 rounded-xl bg-ink/95 text-pearl text-xs shadow-xl border border-gold/40 transform -translate-x-1/2 -translate-y-full select-none"
              style={{
                left: `${(hoveredPoint.x / svgWidth) * 100}%`,
                top: `${(hoveredPoint.y / svgHeight) * 100 - 8}%`,
              }}
            >
              <p className="font-serif font-bold text-gold">{hoveredPoint.displayDate}</p>
              <p className="font-mono text-sm font-semibold">{formatPKR(hoveredPoint.revenue)}</p>
              <p className="text-[10px] text-pearl/70">{hoveredPoint.orders} order{hoveredPoint.orders !== 1 ? "s" : ""}</p>
            </div>
          )}

          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full h-48 sm:h-64 overflow-visible"
          >
            <defs>
              <linearGradient id="goldGradientArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.45" />
                <stop offset="85%" stopColor="#D4AF37" stopOpacity="0.02" />
                <stop offset="100%" stopColor="#D4AF37" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Horizontal Gridlines */}
            {[0.25, 0.5, 0.75, 1].map((ratio, i) => {
              const yVal = paddingY + usableHeight * (1 - ratio);
              return (
                <g key={i}>
                  <line
                    x1={paddingX}
                    y1={yVal}
                    x2={svgWidth - paddingX}
                    y2={yVal}
                    stroke="currentColor"
                    className="text-border/60"
                    strokeDasharray="4 4"
                  />
                  <text
                    x={paddingX - 6}
                    y={yVal + 3}
                    textAnchor="end"
                    className="fill-muted-foreground text-[9px] font-mono"
                  >
                    {Math.round((maxChartRevenue * ratio) / 1000)}k
                  </text>
                </g>
              );
            })}

            {/* Soft Area under curve */}
            <path d={areaD} fill="url(#goldGradientArea)" />

            {/* Crisp Gold Velocity Path */}
            <path
              d={pathD}
              fill="none"
              stroke="#D4AF37"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Interactive Points with Stable Invisible Hit Targets */}
            {pointsCoordinates.map((pt, i) => {
              const isHovered = hoveredPoint?.displayDate === pt.displayDate;
              return (
                <g
                  key={i}
                  onMouseEnter={() =>
                    setHoveredPoint({
                      displayDate: pt.displayDate,
                      revenue: pt.revenue,
                      orders: pt.orders,
                      x: pt.x,
                      y: pt.y,
                    })
                  }
                  onMouseLeave={() => setHoveredPoint(null)}
                  className="cursor-pointer"
                >
                  {/* Stable Wide Transparent Hit Area */}
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="16"
                    fill="transparent"
                  />

                  {/* Vertical Guide */}
                  <line
                    x1={pt.x}
                    y1={pt.y}
                    x2={pt.x}
                    y2={svgHeight - paddingY}
                    stroke="#D4AF37"
                    strokeWidth="1.5"
                    opacity={isHovered ? 0.75 : 0}
                    strokeDasharray="2 2"
                  />

                  {/* Point Node (Rock-solid, no CSS scale jitter) */}
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isHovered ? 6 : 4}
                    fill={isHovered ? "#D4AF37" : "#ffffff"}
                    stroke="#D4AF37"
                    strokeWidth="2.5"
                  />

                  {/* X-axis Date Labels */}
                  <text
                    x={pt.x}
                    y={svgHeight - 8}
                    textAnchor="middle"
                    className="fill-muted-foreground text-[9px] font-sans font-medium select-none pointer-events-none"
                  >
                    {pt.displayDate}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* 4. Two-Column Analytics Matrix: Bestsellers & Geographic Pakistan Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* LEFT: Bestselling Fragrance Leaderboard & Flacon Volumes (7 Cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Bestseller Leaderboard */}
          <div className="p-6 rounded-3xl bg-card border border-border/80 shadow-sm space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                <Award className="size-5 text-gold-deep" />
                <h3 className="font-serif text-lg font-bold text-ink">Bestselling Fragrances Leaderboard</h3>
              </div>
              <span className="text-xs text-muted-foreground font-medium">Ranked by Revenue</span>
            </div>

            <div className="space-y-4">
              {productPerformance.length === 0 ? (
                <div className="text-center py-10 px-4 rounded-2xl border border-dashed border-border/80 bg-pearl/20">
                  <Award className="size-8 text-gold-deep/50 mx-auto mb-2" />
                  <p className="font-serif text-sm font-bold text-ink">No product sales recorded yet</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Bestselling fragrance rankings will automatically populate as customer orders arrive.
                  </p>
                </div>
              ) : (
                productPerformance.slice(0, 5).map((item, index) => {
                const sharePercent = totalRevenue > 0 ? Math.round((item.revenue / totalRevenue) * 100) : 0;
                const isTop1 = index === 0;

                return (
                  <div
                    key={item.product.id}
                    className="p-3.5 rounded-2xl border border-border/70 bg-background flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs hover:border-gold/50 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`size-7 rounded-full grid place-items-center font-serif text-xs font-bold shrink-0 ${
                          isTop1
                            ? "bg-gold text-ink shadow-xs"
                            : index === 1
                            ? "bg-muted text-ink"
                            : "border border-border text-muted-foreground"
                        }`}
                      >
                        #{index + 1}
                      </div>
                      <img
                        src={item.product.image}
                        alt={item.product.name}
                        className="size-11 rounded-xl object-contain bg-pearl border border-gold/30 shrink-0 p-0.5"
                      />
                      <div className="min-w-0">
                        <p className="font-serif text-sm font-bold text-ink truncate leading-tight">
                          {item.product.name}
                        </p>
                        <p className="text-[10px] text-muted-foreground flex items-center gap-1.5 mt-0.5">
                          <span className="uppercase font-semibold">{item.product.category}</span>
                          <span>·</span>
                          <span>Stock: <strong>{item.product.stock} units</strong></span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-5 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-border/40">
                      <div className="text-left sm:text-right">
                        <p className="font-mono text-sm font-bold text-ink">{formatPKR(item.revenue)}</p>
                        <p className="text-[10px] text-gold-deep font-semibold">
                          {item.unitsSold} bottle{item.unitsSold !== 1 ? "s" : ""} sold
                        </p>
                      </div>

                      <div className="w-16">
                        <div className="flex justify-between text-[10px] text-muted-foreground mb-1">
                          <span>{sharePercent}%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full bg-gold rounded-full transition-all"
                            style={{ width: `${sharePercent}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }))}
            </div>
          </div>

          {/* Flacon Volume Size Preference */}
          <div className="p-6 rounded-3xl bg-card border border-border/80 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 className="font-serif text-base font-bold text-ink">Flacon Size & Volume Distribution</h3>
              <span className="text-xs text-muted-foreground font-medium">{totalUnitsSold} Total Bottles</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {volumeBreakdown.slice(0, 4).map((vol) => (
                <div key={vol.label} className="p-3.5 rounded-2xl bg-background border border-border/80 space-y-2">
                  <span className="text-xs font-serif font-bold text-ink block">{vol.label}</span>
                  <div className="flex items-baseline justify-between">
                    <span className="font-mono text-base font-bold text-gold-deep">{vol.units}</span>
                    <span className="text-[10px] text-muted-foreground font-semibold">{vol.percentage}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                    <div className="h-full bg-gold rounded-full" style={{ width: `${vol.percentage}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT: Regional Pakistan Matrix & Payment Method Breakdown (5 Cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Pakistan Regional Matrix */}
          <div className="p-6 rounded-3xl bg-card border border-border/80 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                <MapPin className="size-4 text-gold-deep" />
                <h3 className="font-serif text-lg font-bold text-ink">Regional Pakistan Sales</h3>
              </div>
              <span className="text-xs text-muted-foreground font-medium">Top Hubs</span>
            </div>

            <div className="space-y-3">
              {cityMatrix.length === 0 ? (
                <div className="text-center py-10 px-4 rounded-2xl border border-dashed border-border/80 bg-pearl/20">
                  <MapPin className="size-8 text-gold-deep/50 mx-auto mb-2" />
                  <p className="font-serif text-sm font-bold text-ink">No regional orders recorded yet</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Provincial sales and city distribution will track nationwide customer orders.
                  </p>
                </div>
              ) : (
                cityMatrix.slice(0, 5).map((city, idx) => (
                  <div
                    key={city.city}
                    className="flex items-center justify-between p-3 rounded-2xl bg-background border border-border/70 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="size-5 rounded-full bg-pearl border border-gold/40 grid place-items-center text-[10px] font-bold text-gold-deep shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-ink truncate">{city.city}</p>
                        <p className="text-[10px] text-muted-foreground">{city.topCourier}</p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-mono font-bold text-ink">{formatPKR(city.revenue)}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {city.orders} order{city.orders !== 1 ? "s" : ""} · AOV {formatPKR(city.aov)}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Payment Gateways & COD Liquidity */}
          <div className="p-6 rounded-3xl bg-card border border-border/80 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                <CreditCard className="size-4 text-gold-deep" />
                <h3 className="font-serif text-base font-bold text-ink">Payment Liquidity & Gateways</h3>
              </div>
              <span className="text-xs text-muted-foreground">COD vs Digital</span>
            </div>

            {/* Split Bar */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-emerald-700">Digital Pre-Paid ({paymentBreakdown.digitalPercent}%)</span>
                <span className="text-amber-700">Cash on Delivery ({paymentBreakdown.codPercent}%)</span>
              </div>
              <div className="h-3 w-full rounded-full bg-amber-500/20 flex overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all"
                  style={{ width: `${paymentBreakdown.digitalPercent}%` }}
                />
                <div
                  className="h-full bg-amber-500 transition-all"
                  style={{ width: `${paymentBreakdown.codPercent}%` }}
                />
              </div>
            </div>

            {/* Methods Breakdown List */}
            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <div className="p-3 rounded-2xl bg-background border border-border/70 text-xs">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">COD Balance</p>
                <p className="font-mono font-bold text-ink mt-0.5">{formatPKR(paymentBreakdown.codTotal)}</p>
                <span className="text-[10px] text-amber-600 font-medium">Pending Courier Remittance</span>
              </div>
              <div className="p-3 rounded-2xl bg-background border border-border/70 text-xs">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Digital Receipts</p>
                <p className="font-mono font-bold text-emerald-700 mt-0.5">{formatPKR(paymentBreakdown.digitalTotal)}</p>
                <span className="text-[10px] text-emerald-600 font-medium">JazzCash / Cards Cleared</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 5. Sentry AI Predictive Stock Radar & Depletion Velocity */}
      <div className="p-6 sm:p-7 rounded-3xl bg-card border border-gold/40 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="size-8 rounded-full bg-amber-500/20 border border-amber-500/40 grid place-items-center text-amber-700">
              <Flame className="size-4" />
            </div>
            <div>
              <h3 className="font-serif text-lg font-bold text-ink flex items-center gap-2">
                <span>Sentry AI Predictive Stock Depletion Radar</span>
                <span className="text-[9px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-gold text-ink font-sans font-bold">
                  Automated Forecasting
                </span>
              </h3>
              <p className="text-xs text-muted-foreground">
                Monitors daily burn rates and forecasts when flacon inventory will be exhausted.
              </p>
            </div>
          </div>

          <button
            onClick={() => setActiveTab("inventory")}
            className="text-xs uppercase tracking-wider font-bold text-gold-deep hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>Open Smart Inventory Manager</span>
            <ArrowRight className="size-3.5" />
          </button>
        </div>

        {stockForecast.filter((f) => f.urgency === "out" || f.urgency === "critical" || f.urgency === "warning").length === 0 ? (
          <div className="text-center py-6 px-4 rounded-2xl bg-pearl/20 border border-dashed border-border/80">
            <p className="text-xs text-muted-foreground font-medium">All stock levels are clear and healthy. No depletion warnings.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {stockForecast
              .filter((f) => f.urgency === "out" || f.urgency === "critical" || f.urgency === "warning")
              .slice(0, 6)
              .map((item) => {
              const isOut = item.urgency === "out";
              const isCritical = item.urgency === "critical";

              return (
                <div
                  key={item.product.id}
                  className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                    isOut
                      ? "border-destructive/40 bg-destructive/5"
                      : isCritical
                      ? "border-amber-500/40 bg-amber-500/5"
                      : "border-border/80 bg-background"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-serif text-sm font-bold text-ink truncate">
                        {item.product.name}
                      </p>
                      <p className="text-[10px] text-muted-foreground">{item.product.category}</p>
                    </div>

                    <span
                      className={`text-[9px] uppercase tracking-wider px-2 py-0.5 rounded-full font-bold shrink-0 ${
                        isOut
                          ? "bg-destructive text-white"
                          : isCritical
                          ? "bg-amber-500 text-ink"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {isOut
                        ? "Sold Out"
                        : isCritical
                        ? `Depletion ~${item.daysRemaining}d`
                        : `~${item.daysRemaining}d left`}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-border/40 text-xs">
                    <div>
                      <span className="text-[10px] text-muted-foreground block">Current Stock</span>
                      <span className="font-bold text-ink font-mono">{item.stock} bottles</span>
                    </div>

                    <div>
                      <span className="text-[10px] text-muted-foreground block">Daily Burn</span>
                      <span className="font-bold text-gold-deep font-mono">{item.dailyVelocity} / day</span>
                    </div>

                    <button
                      onClick={() => {
                        setActiveTab("inventory");
                        toast.info(`Switched to Inventory. Restock ${item.product.name}.`);
                      }}
                      className="px-2.5 py-1 rounded-full bg-gold hover:bg-gold-deep hover:text-white text-ink text-[10px] uppercase tracking-wider font-bold transition-colors cursor-pointer"
                    >
                      Restock
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function AdminDashboard() {
  const {
    products,
    categories,
    coupons,
    orders,
    settings,
    auditLogs,
    jobs,
    addAuditLog,
    bulkImportProducts,
    addProduct,
    updateProduct,
    deleteProduct,
    updateStock,
    addCategory,
    deleteCategory,
    addCoupon,
    updateCoupon,
    toggleCoupon,
    deleteCoupon,
    updateOrderStatus,
    updatePaymentStatus,
    updateSettings,
    exportAllStoreData,
    importStoreData,
    resetToDefaults,
    addJob,
    updateJob,
    deleteJob,
    toggleJobStatus,
    refreshDataFromServer,
    purgeCache,
  } = useProductsStore();

  // Authentication State
  const [mounted, setMounted] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);

  const [currentAdminEmail, setCurrentAdminEmail] = useState<string>(() => {
    if (typeof window === "undefined") return "admin@mshaies.com";
    return sessionStorage.getItem("mshaies_admin_email") || localStorage.getItem("mshaies_admin_email") || "admin@mshaies.com";
  });

  useEffect(() => {
    setMounted(true);
    // Keep auth tokens strictly out of localStorage; migrate any legacy localStorage token to ephemeral sessionStorage and purge localStorage
    try {
      const legacyLocalToken = localStorage.getItem("mshaies_admin_token");
      if (legacyLocalToken && !sessionStorage.getItem("mshaies_admin_token")) {
        sessionStorage.setItem("mshaies_admin_token", legacyLocalToken);
      }
      localStorage.removeItem("mshaies_admin_token");
      localStorage.removeItem(AUTH_SESSION_KEY);
    } catch {}

    const storedToken = sessionStorage.getItem("mshaies_admin_token");

    if (storedToken) {
      verifyAdminStatusServerFn({ data: { authToken: storedToken } })
        .then((res) => {
          if (res.valid && res.user?.email) {
            setIsAuthenticated(true);
            setCurrentAdminEmail(res.user.email);
            sessionStorage.setItem("mshaies_admin_token", storedToken);
            sessionStorage.setItem("mshaies_admin_email", res.user.email);
            sessionStorage.setItem(AUTH_SESSION_KEY, "true");
            refreshDataFromServer(true);
          } else {
            setIsAuthenticated(false);
            sessionStorage.removeItem("mshaies_admin_token");
            sessionStorage.removeItem(AUTH_SESSION_KEY);
          }
        })
        .catch(() => {
          setIsAuthenticated(false);
        });
    } else {
      setIsAuthenticated(false);
      sessionStorage.removeItem(AUTH_SESSION_KEY);
    }

  }, []);
  const [adminEmail, setAdminEmail] = useState(() => {
    if (typeof window === "undefined") return "";
    return localStorage.getItem("mshaies_admin_email") || "";
  });
  const [adminPassword, setAdminPassword] = useState("");
  const [isAuthenticating, setIsAuthenticating] = useState(false);

  const [activeTab, setActiveTab] = useState<TabType>(() => {
    if (typeof window !== "undefined") {
      try {
        const params = new URLSearchParams(window.location.search);
        const t = params.get("tab") as TabType;
        const validTabs: TabType[] = ["analytics", "inventory", "products", "categories", "orders", "customers", "shipping", "coupons", "banner", "marketing", "jobs", "settings", "audit"];
        if (t && validTabs.includes(t)) {
          return t;
        }
      } catch {
        // ignore
      }
    }
    return "analytics";
  });
  const [bannerPreviewKey, setBannerPreviewKey] = useState(0);

  // Packaging Boxes State with LocalStorage Persistence
  const [packagingBoxes, setPackagingBoxes] = useState<PackagingBox[]>(() => {
    if (typeof window === "undefined") return DEFAULT_PACKAGING_BOXES;
    try {
      const saved = localStorage.getItem("mshaies_packaging_boxes_v1");
      return saved ? JSON.parse(saved) : DEFAULT_PACKAGING_BOXES;
    } catch {
      return DEFAULT_PACKAGING_BOXES;
    }
  });

  const [isPackagingSectionVisible, setIsPackagingSectionVisible] = useState(() => {
    if (typeof window === "undefined") return true;
    return localStorage.getItem("mshaies_show_packaging_section") !== "false";
  });

  const togglePackagingSectionVisibility = () => {
    setIsPackagingSectionVisible((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("mshaies_show_packaging_section", String(next));
      } catch (e) {
        console.error(e);
      }
      toast.info(next ? "Packaging tracker is now visible" : "Packaging tracker hidden from inventory view");
      return next;
    });
  };

  const savePackagingBoxesList = (next: PackagingBox[]) => {
    setPackagingBoxes(next);
    try {
      localStorage.setItem("mshaies_packaging_boxes_v1", JSON.stringify(next));
    } catch (e) {
      console.error(e);
    }
  };

  const updatePackagingStock = (id: string, deltaOrExact: number, isExact = false) => {
    setPackagingBoxes((prev) => {
      const next = prev.map((box) => {
        if (box.id !== id) return box;
        const newStock = isExact ? Math.max(0, deltaOrExact) : Math.max(0, box.stock + deltaOrExact);
        return { ...box, stock: newStock };
      });
      try {
        localStorage.setItem("mshaies_packaging_boxes_v1", JSON.stringify(next));
      } catch (e) {
        console.error(e);
      }
      return next;
    });
  };

  // Stylized Luxury Confirmation Modal State
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    isDestructive?: boolean;
    icon?: "trash" | "reset" | "warning";
    onConfirm: () => void | Promise<void>;
  } | null>(null);

  const requestConfirm = (config: {
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    isDestructive?: boolean;
    icon?: "trash" | "reset" | "warning";
    onConfirm: () => void | Promise<void>;
  }) => {
    setConfirmModal({
      isOpen: true,
      confirmText: "Confirm",
      cancelText: "Cancel",
      isDestructive: true,
      icon: "trash",
      ...config,
    });
  };

  const handleDeletePackagingBox = (id: string, name: string) => {
    requestConfirm({
      title: "Remove Packaging Box",
      message: `Are you sure you want to remove "${name}" from packaging inventory?`,
      confirmText: "Remove Box",
      cancelText: "Keep Box",
      isDestructive: true,
      icon: "trash",
      onConfirm: () => {
        const next = packagingBoxes.filter((b) => b.id !== id);
        savePackagingBoxesList(next);
        toast.success(`Removed "${name}" from packaging boxes`);
      },
    });
  };

  const handleResetPackagingBoxes = () => {
    requestConfirm({
      title: "Restore Default Packaging Boxes",
      message: "Reset all packaging boxes back to Maison default inventory standards?",
      confirmText: "Restore Defaults",
      cancelText: "Cancel",
      isDestructive: false,
      icon: "reset",
      onConfirm: () => {
        savePackagingBoxesList(DEFAULT_PACKAGING_BOXES);
        toast.success("Restored default packaging boxes");
      },
    });
  };

  // Performance Cache System State
  const [cacheStats, setCacheStats] = useState<{
    hits: number;
    misses: number;
    staleHits: number;
    writes: number;
    purges: number;
    totalKeys: number;
    hitRatio: number;
    lastPurgedAt: string | null;
  } | null>(null);
  const [isPurgingCache, setIsPurgingCache] = useState(false);

  const fetchCacheStats = async () => {
    try {
      const adminToken = typeof sessionStorage !== "undefined"
        ? sessionStorage.getItem("mshaies_admin_token")
        : null;
      if (!adminToken) return;
      const res = await getCacheStatsServerFn({ data: { authToken: adminToken } });
      if (res.success && res.stats) {
        setCacheStats(res.stats as any);
      }
    } catch {}
  };

  const handlePurgeCache = async () => {
    setIsPurgingCache(true);
    const toastId = toast.loading("Purging server & client cache...");
    try {
      await purgeCache();
      await fetchCacheStats();
      toast.success("Maison cache purged! Store synchronized with live database.", { id: toastId });
    } catch (err: any) {
      toast.error(err?.message || "Failed to purge cache.", { id: toastId });
    } finally {
      setIsPurgingCache(false);
    }
  };

  // Email Notification & SMTP Dispatcher State
  const [emailConfig, setEmailConfig] = useState<{
    provider: "resend" | "gmail" | "smtp";
    resendApiKey: string;
    hasResendApiKey?: boolean;
    emailFrom: string;
    gmailUser: string;
    gmailAppPassword: string;
    hasGmailPassword?: boolean;
    smtpHost: string;
    smtpPort: number;
    smtpUser: string;
    smtpPass: string;
    hasSmtpPass?: boolean;
    smtpSecure?: boolean;
    adminEmail: string;
    isConfigured?: boolean;
  }>({
    provider: "resend",
    resendApiKey: "",
    hasResendApiKey: false,
    emailFrom: "",
    gmailUser: "m.shaiesfragrances@gmail.com",
    gmailAppPassword: "",
    hasGmailPassword: false,
    smtpHost: "smtp.gmail.com",
    smtpPort: 465,
    smtpUser: "m.shaiesfragrances@gmail.com",
    smtpPass: "",
    hasSmtpPass: false,
    smtpSecure: true,
    adminEmail: "m.shaiesfragrances@gmail.com",
    isConfigured: false,
  });
  const [isSavingEmailConfig, setIsSavingEmailConfig] = useState(false);
  const [isTestingEmail, setIsTestingEmail] = useState(false);
  const [testRecipient, setTestRecipient] = useState("m.shaiesfragrances@gmail.com");
  const [resendingOrderId, setResendingOrderId] = useState<string | null>(null);

  const fetchEmailConfig = async () => {
    try {
      const adminToken =
        typeof sessionStorage !== "undefined"
          ? sessionStorage.getItem("mshaies_admin_token")
          : null;
      if (!adminToken) return;
      const res = await getEmailConfigServerFn({ data: { authToken: adminToken } });
      if (res.success && res.config) {
        setEmailConfig((prev) => ({
          provider: (res.config?.provider as any) || prev.provider || "resend",
          resendApiKey: res.config?.resendApiKey || "",
          hasResendApiKey: Boolean(res.config?.hasResendApiKey),
          emailFrom: res.config?.emailFrom || prev.emailFrom || "",
          gmailUser: res.config?.gmailUser || prev.gmailUser || "m.shaiesfragrances@gmail.com",
          gmailAppPassword: res.config?.hasGmailPassword ? "••••••••••••••••" : "",
          hasGmailPassword: Boolean(res.config?.hasGmailPassword),
          smtpHost: res.config?.smtpHost || prev.smtpHost || "smtp.gmail.com",
          smtpPort: res.config?.smtpPort || prev.smtpPort || 465,
          smtpUser: res.config?.smtpUser || prev.smtpUser || "m.shaiesfragrances@gmail.com",
          smtpPass: res.config?.hasSmtpPass ? "••••••••••••••••" : "",
          hasSmtpPass: Boolean(res.config?.hasSmtpPass),
          smtpSecure: res.config?.smtpSecure ?? prev.smtpSecure ?? true,
          adminEmail: res.config?.adminEmail || prev.adminEmail || "m.shaiesfragrances@gmail.com",
          isConfigured: Boolean(res.config?.isConfigured),
        }));
        if (res.config.adminEmail) {
          setTestRecipient(res.config.adminEmail);
        }
      }
    } catch {}
  };

  const handleSaveEmailConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingEmailConfig(true);
    const toastId = toast.loading("Saving email dispatcher settings to database...");
    try {
      const adminToken =
        typeof sessionStorage !== "undefined"
          ? sessionStorage.getItem("mshaies_admin_token")
          : null;
      const res = await saveEmailConfigServerFn({
        data: {
          authToken: adminToken || undefined,
          ...emailConfig,
        },
      });
      if (res.success) {
        toast.success(res.message || "Email dispatcher settings saved successfully!", { id: toastId });
        await fetchEmailConfig();
      } else {
        toast.error(res.error || "Failed to save email settings.", { id: toastId });
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to save email settings.", { id: toastId });
    } finally {
      setIsSavingEmailConfig(false);
    }
  };

  const handleSendTestEmail = async () => {
    if (!testRecipient || !testRecipient.includes("@")) {
      toast.error("Please enter a valid recipient email address for testing.");
      return;
    }
    setIsTestingEmail(true);
    const toastId = toast.loading(`Dispatching test verification email to ${testRecipient}...`);
    try {
      const adminToken =
        typeof sessionStorage !== "undefined"
          ? sessionStorage.getItem("mshaies_admin_token")
          : null;
      const res = await testEmailServerFn({
        data: {
          authToken: adminToken || undefined,
          targetEmail: testRecipient,
        },
      });
      if (res.success) {
        toast.success(res.message || "Test email delivered successfully! Please check your inbox.", { id: toastId });
      } else {
        toast.error(res.error || "Failed to dispatch test verification email.", { id: toastId });
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to dispatch test email.", { id: toastId });
    } finally {
      setIsTestingEmail(false);
    }
  };

  const handleResendOrderEmail = async (orderId: string) => {
    setResendingOrderId(orderId);
    const toastId = toast.loading(`Dispatching confirmation & invoice email for Order #${orderId}...`);
    try {
      const adminToken =
        typeof sessionStorage !== "undefined"
          ? sessionStorage.getItem("mshaies_admin_token")
          : null;
      const res = await resendOrderNotificationServerFn({
        data: {
          authToken: adminToken || undefined,
          orderId,
        },
      });
      if (res.success) {
        toast.success(res.message || `Order #${orderId} email dispatched successfully!`, { id: toastId });
      } else {
        toast.error(res.error || `Failed to dispatch Order #${orderId} emails. Check Email Settings.`, { id: toastId });
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to resend order email.", { id: toastId });
    } finally {
      setResendingOrderId(null);
    }
  };

  useEffect(() => {
    if (activeTab === "settings" && isAuthenticated) {
      fetchCacheStats();
      fetchEmailConfig();
    }
  }, [activeTab, isAuthenticated]);

  // Editing & Adding Packaging Box Modals State
  const [editingPackagingBox, setEditingPackagingBox] = useState<PackagingBox | null>(null);
  const [showAddPackagingModal, setShowAddPackagingModal] = useState(false);
  const [newPackagingBox, setNewPackagingBox] = useState<PackagingBox>({
    id: "",
    name: "",
    category: "attar",
    stock: 50,
    suitableFor: "",
    material: "",
    minThreshold: 20,
    image: "/product-box.jpg",
  });

  // Inventory Filter & Search State
  const [inventoryCategoryFilter, setInventoryCategoryFilter] = useState<"all" | "fragrances" | "watches" | "boxes">("all");
  const [inventorySearchQuery, setInventorySearchQuery] = useState("");

  // Add Product Form State
  const [showAddModal, setShowAddModal] = useState(false);
  const [newProduct, setNewProduct] = useState({
    name: "",
    price: 12000,
    category: "Attars",
    volume: "12ml Pure Attar",
    stock: 20,
    tagline: "",
    notes: "",
    topNotes: "",
    heartNotes: "",
    baseNotes: "",
    image: "/product-box.jpg",
    images: ["/product-box.jpg"] as string[],
    description: "",
    isFeatured: true,
    gender: "Unisex" as const,
    longevityHours: 18,
    sillageRating: "Strong" as const,
    fragranceFamily: "Woody Oud",
    inspiredBy: "",
    samplePrice: 650,
    batchNumber: "MSH-2026-B1",
    availableSizes: ["6ml", "12ml", "50ml"] as string[],
  });

  // Gallery URL Inputs
  const [newGalleryUrlInput, setNewGalleryUrlInput] = useState("");
  const [editGalleryUrlInput, setEditGalleryUrlInput] = useState("");

  // Bulk CSV Upload State
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkCsvInput, setBulkCsvInput] = useState("");

  // Audit Logs Filter State
  const [auditSearchQuery, setAuditSearchQuery] = useState("");
  const [auditCategoryFilter, setAuditCategoryFilter] = useState("All");

  // Customer Segmentation Filter
  const [customerSegment, setCustomerSegment] = useState<"all" | "whales" | "repeat" | "new">("all");

  // Category State
  const [newCategoryName, setNewCategoryName] = useState("");

  // Inline Price & Volume Editing State
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [tempPrice, setTempPrice] = useState<number>(0);
  const [editingVolumeId, setEditingVolumeId] = useState<string | null>(null);
  const [tempVolume, setTempVolume] = useState<string>("");

  // Full Edit Product Modal State
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isSavingProduct, setIsSavingProduct] = useState(false);

  // Discount / Coupon Form State
  const [newCoupon, setNewCoupon] = useState<{
    code: string;
    type: "percent" | "flat" | "shipping";
    value: number;
    minOrder: number;
    maxUses: number;
    expiryDate: string;
    description: string;
  }>({
    code: "",
    type: "percent",
    value: 15,
    minOrder: 0,
    maxUses: 100,
    expiryDate: "2026-12-31",
    description: "",
  });

  // Edit Existing Coupon State
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);

  // Settings State Form
  const [settingsForm, setSettingsForm] = useState(settings);

  // Synchronize settingsForm whenever settings are fetched or refreshed from server
  useEffect(() => {
    if (settings) {
      setSettingsForm((prev) => ({
        ...prev,
        ...settings,
      }));
    }
  }, [settings]);

  // Flacon Sizes State Helpers for Store Settings
  const flaconSizesList: FlaconSizeOption[] = (settingsForm.flaconSizes && settingsForm.flaconSizes.length > 0)
    ? settingsForm.flaconSizes
    : DEFAULT_FLACON_SIZES;

  const handleUpdateFlaconSize = (index: number, updates: Partial<FlaconSizeOption>) => {
    const updated = flaconSizesList.map((item, i) => i === index ? { ...item, ...updates } : item);
    setSettingsForm({ ...settingsForm, flaconSizes: updated });
  };

  const handleAddFlaconSize = () => {
    const newSize: FlaconSizeOption = {
      id: `custom-${Date.now().toString().slice(-4)}`,
      ml: "100ml",
      label: "100ml",
      sub: "Grand Extrait",
      multiplier: 1.0,
      isEnabled: true,
    };
    setSettingsForm({ ...settingsForm, flaconSizes: [...flaconSizesList, newSize] });
    toast.success("Added new size option! Configure its label and price multiplier below.");
  };

  const handleRemoveFlaconSize = (index: number) => {
    if (flaconSizesList.length <= 1) {
      toast.error("You must have at least one flacon size option.");
      return;
    }
    const updated = flaconSizesList.filter((_, i) => i !== index);
    setSettingsForm({ ...settingsForm, flaconSizes: updated });
    toast.info("Flacon size removed.");
  };

  const handleResetFlaconSizes = () => {
    setSettingsForm({ ...settingsForm, flaconSizes: DEFAULT_FLACON_SIZES });
    toast.success("Reset flacon sizes to default Maison standards!");
  };

  // Banner Deck & Announcement Ticker Helpers
  const promotionalSlidesList: PromotionalSlide[] =
    settingsForm.promotionalSlides !== undefined && settingsForm.promotionalSlides !== null
      ? settingsForm.promotionalSlides
      : DEFAULT_PROMOTIONAL_SLIDES;

  const [editingSlideIndex, setEditingSlideIndex] = useState<number | null>(null);
  const [activeBannerSubTab, setActiveBannerSubTab] = useState<"main-banner" | "top-bar">("main-banner");

  const handleUploadHeroBannerImage = async (dataUrl: string) => {
    const nextMode =
      settingsForm.heroBannerDisplayMode === "slides"
        ? "image"
        : settingsForm.heroBannerDisplayMode || "image";
    const updated = {
      ...settingsForm,
      heroBannerImage: dataUrl,
      heroBannerActive: true,
      heroBannerDisplayMode: nextMode,
    };
    setSettingsForm(updated);
    setBannerPreviewKey((k) => k + 1);
    const toastId = toast.loading("Saving uploaded banner picture to Supabase database...");
    const res = await updateSettings(updated);
    if (res.success) {
      const timeStr = new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" });
      setLastSavedStatus(`Banner picture saved to Supabase at ${timeStr}`);
      toast.success("✓ Banner picture uploaded, activated & saved to Supabase database!", { id: toastId });
      await refreshDataFromServer(true);
    } else {
      toast.error(res.error || "Banner preview updated, click 'Save Banner to Website' to sync.", { id: toastId });
    }
  };

  const handleUpdatePromotionalSlide = (index: number, updates: Partial<PromotionalSlide>) => {
    setSettingsForm((prev) => {
      const currentList = Array.isArray(prev.promotionalSlides)
        ? prev.promotionalSlides
        : DEFAULT_PROMOTIONAL_SLIDES;
      const updated = currentList.map((item, i) => (i === index ? { ...item, ...updates } : item));
      return { ...prev, promotionalSlides: updated };
    });
    setBannerPreviewKey((k) => k + 1);
  };

  const handleAddPromotionalSlide = async () => {
    const newSlide: PromotionalSlide = {
      id: `slide-custom-${Date.now().toString().slice(-4)}`,
      tag: "Maison Exclusive · New Release",
      title: "Handcrafted Luxury Fragrances For Discerning Connoisseurs",
      subtitle: "Experience alcohol-free attars & high-concentration extrait perfumes with nationwide delivery.",
      code: "LUXE15",
      buttonText: "Shop Collection",
      linkUrl: "/shop",
      icon: "sparkles",
      isEnabled: true,
    };
    const updated = [...promotionalSlidesList, newSlide];
    const newForm = { ...settingsForm, promotionalSlides: updated, heroBannerActive: true };
    setSettingsForm(newForm);
    setEditingSlideIndex(updated.length - 1);
    setBannerPreviewKey((k) => k + 1);

    const toastId = toast.loading("Adding slide & saving to database...");
    const res = await updateSettings(newForm);
    if (res.success) {
      toast.success("✓ Added new banner slide and saved to database!", { id: toastId });
      refreshDataFromServer();
    } else {
      toast.error(res.error || "Failed to save new slide to database.", { id: toastId });
    }
  };

  const handleRemovePromotionalSlide = async (index: number) => {
    const currentList = Array.isArray(settingsForm.promotionalSlides)
      ? settingsForm.promotionalSlides
      : DEFAULT_PROMOTIONAL_SLIDES;
    const updated = currentList.filter((_, i) => i !== index);
    const updates: Partial<typeof settingsForm> = {
      promotionalSlides: updated,
    };
    if (updated.length === 0 && !hasCustomHeroBannerGraphic(settingsForm.heroBannerImage)) {
      updates.heroBannerActive = false;
    }
    const newForm = { ...settingsForm, ...updates };
    setSettingsForm(newForm);
    if (editingSlideIndex === index) setEditingSlideIndex(null);
    else if (editingSlideIndex !== null && editingSlideIndex > index) setEditingSlideIndex(editingSlideIndex - 1);
    setBannerPreviewKey((k) => k + 1);

    const toastId = toast.loading(
      updated.length === 0
        ? "Deleting slide & deactivating promotional carousel in database..."
        : "Removing slide & saving to database..."
    );
    const res = await updateSettings(newForm);
    if (res.success) {
      toast.success(
        updated.length === 0
          ? "✓ All promotional slides deleted! Banner is deactivated and saved to database."
          : "✓ Slide removed and saved to database successfully!",
        { id: toastId }
      );
      await refreshDataFromServer(true);
    } else {
      toast.error(res.error || "Failed to save slide deletion to database.", { id: toastId });
    }
  };

  const handleResetPromotionalSlides = async () => {
    const newForm = {
      ...settingsForm,
      promotionalSlides: DEFAULT_PROMOTIONAL_SLIDES,
      heroBannerActive: true,
    };
    setSettingsForm(newForm);
    setEditingSlideIndex(null);
    setBannerPreviewKey((k) => k + 1);

    const toastId = toast.loading("Restoring default slides & saving to database...");
    const res = await updateSettings(newForm);
    if (res.success) {
      toast.success("✓ Promotional slides restored to defaults and saved to database!", { id: toastId });
      refreshDataFromServer();
    } else {
      toast.error(res.error || "Failed to restore slides in database.", { id: toastId });
    }
  };

  const handleToggleHeroBannerActive = async (active: boolean) => {
    const updated = { ...settingsForm, heroBannerActive: active };
    setSettingsForm(updated);
    setBannerPreviewKey((k) => k + 1);
    const toastId = toast.loading(active ? "Activating Promotional Banner in database..." : "Hiding Promotional Banner in database...");
    const res = await updateSettings(updated);
    if (res.success) {
      toast.success(
        active
          ? "✓ Promotional Banner is now LIVE across the storefront and saved to database!"
          : "✓ Promotional Banner REMOVED / HIDDEN from storefront and saved to database!",
        { id: toastId }
      );
      refreshDataFromServer();
    } else {
      toast.error(res.error || "Failed to update banner status in database.", { id: toastId });
    }
  };

  const announcementItemsList: AnnouncementItem[] =
    settingsForm.announcementItems !== undefined && settingsForm.announcementItems !== null
      ? settingsForm.announcementItems
      : DEFAULT_ANNOUNCEMENT_ITEMS;

  const [editingTickerIndex, setEditingTickerIndex] = useState<number | null>(null);

  const handleUpdateAnnouncementItem = (index: number, updates: Partial<AnnouncementItem>) => {
    setSettingsForm((prev) => {
      const currentList = Array.isArray(prev.announcementItems)
        ? prev.announcementItems
        : DEFAULT_ANNOUNCEMENT_ITEMS;
      const updated = currentList.map((item, i) => (i === index ? { ...item, ...updates } : item));
      const extraSync: Partial<typeof settingsForm> = {};
      if (index === 0) {
        if (updates.text !== undefined) extraSync.announcementText = updates.text;
        if (updates.code !== undefined) extraSync.announcementCode = updates.code;
      }
      return { ...prev, announcementItems: updated, ...extraSync };
    });
  };

  const handleAddAnnouncementItem = async () => {
    const newItem: AnnouncementItem = {
      id: `item-custom-${Date.now().toString().slice(-4)}`,
      badge: "Special Promotion",
      text: "Enjoy complimentary velvet gift pouches on orders over Rs 5,000",
      code: "FREEGIFT",
      linkText: "Explore",
      linkTo: "/shop",
      icon: "sparkles",
      isEnabled: true,
    };
    const currentList = Array.isArray(settingsForm.announcementItems)
      ? settingsForm.announcementItems
      : DEFAULT_ANNOUNCEMENT_ITEMS;
    const updated = [...currentList, newItem];
    const newForm = { ...settingsForm, announcementItems: updated, announcementActive: true };
    setSettingsForm(newForm);
    setEditingTickerIndex(updated.length - 1);

    const toastId = toast.loading("Adding announcement item & saving to database...");
    const res = await updateSettings(newForm);
    if (res.success) {
      toast.success("✓ Added new announcement item and saved to database!", { id: toastId });
      refreshDataFromServer();
    } else {
      toast.error(res.error || "Failed to save announcement item to database.", { id: toastId });
    }
  };

  const handleRemoveAnnouncementItem = async (index: number) => {
    const currentList = Array.isArray(settingsForm.announcementItems)
      ? settingsForm.announcementItems
      : DEFAULT_ANNOUNCEMENT_ITEMS;
    const updated = currentList.filter((_, i) => i !== index);
    const updates: Partial<typeof settingsForm> = {
      announcementItems: updated,
    };
    if (updated.length === 0) {
      updates.announcementActive = false;
      updates.announcementText = "";
      updates.announcementCode = "";
    } else if (index === 0) {
      updates.announcementText = updated[0]?.text || "";
      updates.announcementCode = updated[0]?.code || "";
    }
    const newForm = { ...settingsForm, ...updates };
    setSettingsForm(newForm);
    if (editingTickerIndex === index) setEditingTickerIndex(null);
    else if (editingTickerIndex !== null && editingTickerIndex > index) setEditingTickerIndex(editingTickerIndex - 1);

    const toastId = toast.loading(
      updated.length === 0
        ? "Deleting item and hiding announcement bar in database..."
        : "Removing announcement item & saving to database..."
    );
    const res = await updateSettings(newForm);
    if (res.success) {
      toast.success(
        updated.length === 0
          ? "✓ All announcement items deleted! Top bar is hidden and saved to database."
          : "✓ Announcement item removed and saved to database successfully!",
        { id: toastId }
      );
      await refreshDataFromServer(true);
    } else {
      toast.error(res.error || "Failed to save deletion to database.", { id: toastId });
    }
  };

  const handleResetAnnouncementItems = async () => {
    const updates = {
      ...settingsForm,
      announcementItems: DEFAULT_ANNOUNCEMENT_ITEMS,
      announcementActive: true,
      announcementText: DEFAULT_ANNOUNCEMENT_ITEMS[0]?.text || "",
      announcementCode: DEFAULT_ANNOUNCEMENT_ITEMS[0]?.code || "",
    };
    setSettingsForm(updates);
    setEditingTickerIndex(null);

    const toastId = toast.loading("Restoring default offers & saving to database...");
    const res = await updateSettings(updates);
    if (res.success) {
      toast.success("✓ Announcement items restored to defaults and saved to database!", { id: toastId });
      refreshDataFromServer();
    } else {
      toast.error(res.error || "Failed to restore announcement items in database.", { id: toastId });
    }
  };

  const handleToggleAnnouncementActive = async (active: boolean) => {
    const updated = { ...settingsForm, announcementActive: active };
    setSettingsForm(updated);
    const toastId = toast.loading(active ? "Activating Announcement Bar in database..." : "Hiding Announcement Bar in database...");
    const res = await updateSettings(updated);
    if (res.success) {
      toast.success(
        active
          ? "✓ Top Announcement Bar is now LIVE on store header and saved to database!"
          : "✓ Top Announcement Bar REMOVED / HIDDEN from store and saved to database!",
        { id: toastId }
      );
      refreshDataFromServer();
    } else {
      toast.error(res.error || "Failed to update announcement bar status in database.", { id: toastId });
    }
  };

  // Custom ML inputs & handlers for Add and Edit fragrance modals
  const [newCustomMlInput, setNewCustomMlInput] = useState("");
  const [editCustomMlInput, setEditCustomMlInput] = useState("");

  const handleAddNewCustomMl = (val?: string) => {
    const raw = (val !== undefined ? val : newCustomMlInput).trim();
    if (!raw) return;
    const formatted = /^\d+$/.test(raw) ? `${raw}ml` : raw;
    const current = newProduct.availableSizes || flaconSizesList.filter(s => s.isEnabled).map(s => s.label);
    if (!current.includes(formatted)) {
      setNewProduct(prev => ({
        ...prev,
        availableSizes: [...current, formatted],
      }));
      if (!flaconSizesList.some(s => s.label.toLowerCase() === formatted.toLowerCase())) {
        const details = getCustomSizeDetails(formatted);
        const newOption: FlaconSizeOption = {
          id: formatted.toLowerCase().replace(/[^a-z0-9]/g, "-"),
          label: formatted,
          ml: formatted,
          sub: details.sub,
          multiplier: details.multiplier,
          isEnabled: true,
        };
        setSettingsForm(prev => ({
          ...prev,
          flaconSizes: [...flaconSizesList, newOption],
        }));
      }
      toast.success(`Added ${formatted} to size options!`);
    } else {
      toast.info(`${formatted} is already in the size list.`);
    }
    setNewCustomMlInput("");
  };

  const handleRemoveNewSizeOption = (sizeLabel: string) => {
    const current = newProduct.availableSizes || flaconSizesList.filter(s => s.isEnabled).map(s => s.label);
    setNewProduct(prev => ({
      ...prev,
      availableSizes: current.filter(s => s.toLowerCase() !== sizeLabel.toLowerCase()),
    }));
  };

  const handleAddEditCustomMl = (val?: string) => {
    if (!editingProduct) return;
    const raw = (val !== undefined ? val : editCustomMlInput).trim();
    if (!raw) return;
    const formatted = /^\d+$/.test(raw) ? `${raw}ml` : raw;
    const current = editingProduct.availableSizes || flaconSizesList.filter(s => s.isEnabled).map(s => s.label);
    if (!current.includes(formatted)) {
      setEditingProduct(prev => prev ? ({
        ...prev,
        availableSizes: [...current, formatted],
      }) : null);
      if (!flaconSizesList.some(s => s.label.toLowerCase() === formatted.toLowerCase())) {
        const details = getCustomSizeDetails(formatted);
        const newOption: FlaconSizeOption = {
          id: formatted.toLowerCase().replace(/[^a-z0-9]/g, "-"),
          label: formatted,
          ml: formatted,
          sub: details.sub,
          multiplier: details.multiplier,
          isEnabled: true,
        };
        setSettingsForm(prev => ({
          ...prev,
          flaconSizes: [...flaconSizesList, newOption],
        }));
      }
      toast.success(`Added ${formatted} to size options!`);
    } else {
      toast.info(`${formatted} is already in the size list.`);
    }
    setEditCustomMlInput("");
  };

  const handleRemoveEditSizeOption = (sizeLabel: string) => {
    if (!editingProduct) return;
    const current = editingProduct.availableSizes || flaconSizesList.filter(s => s.isEnabled).map(s => s.label);
    setEditingProduct(prev => prev ? ({
      ...prev,
      availableSizes: current.filter(s => s.toLowerCase() !== sizeLabel.toLowerCase()),
    }) : null);
  };

  // Display size lists for Add & Edit modals (merges store settings with product custom sizes)
  const displaySizesForNew = useMemo(() => {
    const map = new Map<string, FlaconSizeOption>();
    flaconSizesList.forEach(s => map.set(s.label.toLowerCase(), s));
    (newProduct.availableSizes || []).forEach(sz => {
      if (sz && !map.has(sz.toLowerCase())) {
        const details = getCustomSizeDetails(sz);
        map.set(sz.toLowerCase(), {
          id: sz.toLowerCase().replace(/[^a-z0-9]/g, "-"),
          label: sz,
          ml: sz,
          sub: details.sub,
          multiplier: details.multiplier,
          isEnabled: true,
        });
      }
    });
    return Array.from(map.values());
  }, [flaconSizesList, newProduct.availableSizes]);

  const displaySizesForEdit = useMemo(() => {
    const map = new Map<string, FlaconSizeOption>();
    flaconSizesList.forEach(s => map.set(s.label.toLowerCase(), s));
    (editingProduct?.availableSizes || []).forEach(sz => {
      if (sz && !map.has(sz.toLowerCase())) {
        const details = getCustomSizeDetails(sz);
        map.set(sz.toLowerCase(), {
          id: sz.toLowerCase().replace(/[^a-z0-9]/g, "-"),
          label: sz,
          ml: sz,
          sub: details.sub,
          multiplier: details.multiplier,
          isEnabled: true,
        });
      }
    });
    return Array.from(map.values());
  }, [flaconSizesList, editingProduct?.availableSizes]);

  // Backup Import State
  const [backupJsonInput, setBackupJsonInput] = useState("");

  // Orders Filter & Search State
  const [orderSearchQuery, setOrderSearchQuery] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("All");

  // Courier Dispatch Modal State
  const [dispatchOrder, setDispatchOrder] = useState<Order | null>(null);
  const [courierNameInput, setCourierNameInput] = useState("TCS Express");
  const [trackingNumberInput, setTrackingNumberInput] = useState("");

  // Customer Directory Search & CRM Dossier State
  const [customerSearchQuery, setCustomerSearchQuery] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<{
    key: string;
    phone: string;
    name: string;
    email: string;
    city: string;
    address: string;
    totalSpent: number;
    orderCount: number;
    lastOrderDate: string;
    orders: Order[];
  } | null>(null);
  const [customerNotes, setCustomerNotes] = useState<Record<string, string>>(() => {
    if (typeof window === "undefined") return {};
    try {
      const saved = localStorage.getItem("mshaies_crm_notes");
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [crmNoteDraft, setCrmNoteDraft] = useState("");
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isAuthenticated) return;
    const token = typeof sessionStorage !== "undefined" ? sessionStorage.getItem("mshaies_admin_token") : null;
    if (!token) return;
    getCrmNotesServerFn({ data: { authToken: token } })
      .then((res) => {
        if (res?.success && res.notes) {
          setCustomerNotes(res.notes);
          try {
            localStorage.setItem("mshaies_crm_notes", JSON.stringify(res.notes));
          } catch {}
        }
      })
      .catch(() => {});
  }, [isAuthenticated]);

  // Job Vacancies & Candidate Applications State & Handlers
  const [jobsSubTab, setJobsSubTab] = useState<"vacancies" | "applications">("vacancies");
  const [jobApplications, setJobApplications] = useState<StoredJobApplication[]>([]);
  const [loadingJobApplications, setLoadingJobApplications] = useState(false);
  const [updatingAppId, setUpdatingAppId] = useState<string | null>(null);
  const [applicationStatusFilter, setApplicationStatusFilter] = useState<"All" | StoredJobApplication["status"]>("All");
  const [showAddJobModal, setShowAddJobModal] = useState(false);

  const loadJobApplications = async () => {
    const token = typeof sessionStorage !== "undefined" ? sessionStorage.getItem("mshaies_admin_token") : null;
    if (!token) return;
    setLoadingJobApplications(true);
    try {
      const res = await getJobApplicationsServerFn({ data: { authToken: token } });
      if (res?.success && Array.isArray(res.applications)) {
        setJobApplications(res.applications);
      }
    } catch (err) {
      console.warn("[Admin] Failed to load job applications:", err);
    } finally {
      setLoadingJobApplications(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated && activeTab === "jobs") {
      loadJobApplications();
    }
  }, [isAuthenticated, activeTab]);

  const handleUpdateApplicationStatus = async (
    applicationId: string,
    status: StoredJobApplication["status"]
  ) => {
    const token = typeof sessionStorage !== "undefined" ? sessionStorage.getItem("mshaies_admin_token") : null;
    if (!token) {
      toast.error("Your admin session expired. Please sign out and sign in again.");
      return;
    }
    const prev = jobApplications;
    setUpdatingAppId(applicationId);
    setJobApplications((list) => list.map((a) => (a.id === applicationId ? { ...a, status } : a)));
    const toastId = toast.loading(
      status === "Shortlisted"
        ? "Saving Shortlisted status & sending interview email..."
        : `Saving status (${status})...`
    );
    try {
      const res = await updateJobApplicationStatusServerFn({
        data: { authToken: token, applicationId, status },
      });
      if (!res?.success) {
        setJobApplications(prev);
        toast.error(res?.error || "Could not save status to database. Please re-sign in and try again.", { id: toastId });
      } else {
        if (Array.isArray(res.applications)) setJobApplications(res.applications);
        if (status === "Shortlisted") {
          if (res.emailSent) {
            toast.success("Saved! Candidate shortlisted & interview invitation email sent.", { id: toastId });
          } else if (res.emailError) {
            toast.warning(`Saved as Shortlisted, but email failed: ${res.emailError}`, { id: toastId });
          } else {
            toast.success("Saved! Candidate marked as Shortlisted.", { id: toastId });
          }
        } else {
          toast.success(`Saved! Candidate marked as ${status}.`, { id: toastId });
        }
      }
    } catch (err: any) {
      setJobApplications(prev);
      toast.error(err?.message || "Network error while saving status. Please refresh and try again.", { id: toastId });
    } finally {
      setUpdatingAppId(null);
    }
  };

  const handleDeleteApplication = async (applicationId: string) => {
    const token = typeof sessionStorage !== "undefined" ? sessionStorage.getItem("mshaies_admin_token") : null;
    if (!token) {
      toast.error("Your admin session expired. Please sign out and sign in again.");
      return;
    }
    const prev = jobApplications;
    setUpdatingAppId(applicationId);
    setJobApplications((list) => list.filter((a) => a.id !== applicationId));
    try {
      const res = await deleteJobApplicationServerFn({
        data: { authToken: token, applicationId },
      });
      if (!res?.success) {
        setJobApplications(prev);
        toast.error(res?.error || "Could not delete application.");
      } else {
        if (Array.isArray(res.applications)) setJobApplications(res.applications);
        toast.success("Application deleted.");
      }
    } catch (err: any) {
      setJobApplications(prev);
      toast.error(err?.message || "Network error while deleting application.");
    } finally {
      setUpdatingAppId(null);
    }
  };
  const [editingJob, setEditingJob] = useState<JobPosting | null>(null);
  const [jobSearchQuery, setJobSearchQuery] = useState("");
  const [jobDepartmentFilter, setJobDepartmentFilter] = useState("All");
  const [jobForm, setJobForm] = useState<{
    title: string;
    department: string;
    location: string;
    type: "Full-Time" | "Part-Time" | "Contract" | "Internship";
    experience: string;
    salaryRange: string;
    description: string;
    requirementsText: string;
    benefitsText: string;
    status: "Open" | "Closed";
  }>({
    title: "",
    department: "Perfumery Studio",
    location: "Pakistan Studio / Nationwide",
    type: "Full-Time",
    experience: "1-3 Years",
    salaryRange: "PKR 85,000 - 140,000 / Month",
    description: "",
    requirementsText: "",
    benefitsText: "",
    status: "Open",
  });

  const [isSavingJob, setIsSavingJob] = useState(false);

  const handleSaveJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingJob) return;
    if (!jobForm.title.trim() || !jobForm.description.trim()) {
      toast.error("Please provide both Job Title and Description.");
      return;
    }

    const requirements = jobForm.requirementsText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    const benefits = jobForm.benefitsText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    setIsSavingJob(true);
    try {
      const payload = {
        title: jobForm.title.trim(),
        department: jobForm.department.trim(),
        location: jobForm.location.trim(),
        type: jobForm.type,
        experience: jobForm.experience.trim(),
        salaryRange: jobForm.salaryRange.trim() || undefined,
        description: jobForm.description.trim(),
        requirements,
        benefits,
        status: jobForm.status,
      };

      const res = editingJob
        ? await updateJob(editingJob.id, payload)
        : await addJob(payload);

      if (!res.success) {
        toast.error(res.error || "Could not save job vacancy. Please re-sign in and try again.");
        return;
      }

      toast.success(
        editingJob
          ? "Job vacancy updated and synced live!"
          : "New artisanal vacancy saved & published live to Careers page!"
      );

      setShowAddJobModal(false);
      setEditingJob(null);
      setJobForm({
        title: "",
        department: "Perfumery Studio",
        location: "Pakistan Studio / Nationwide",
        type: "Full-Time",
        experience: "1-3 Years",
        salaryRange: "PKR 85,000 - 140,000 / Month",
        description: "",
        requirementsText: "",
        benefitsText: "",
        status: "Open",
      });
    } finally {
      setIsSavingJob(false);
    }
  };

  const openEditJobModal = (job: JobPosting) => {
    setEditingJob(job);
    setJobForm({
      title: job.title,
      department: job.department,
      location: job.location,
      type: job.type,
      experience: job.experience,
      salaryRange: job.salaryRange || "",
      description: job.description,
      requirementsText: job.requirements?.join("\n") || "",
      benefitsText: job.benefits?.join("\n") || "",
      status: job.status,
    });
    setShowAddJobModal(true);
  };

  // Keep settings form in sync from store on initial load or after saving
  const isSettingsInitializedRef = useRef(false);
  useEffect(() => {
    if (!isSettingsInitializedRef.current && settings) {
      setSettingsForm(settings);
      isSettingsInitializedRef.current = true;
    }
  }, [settings]);

  // Supabase Auth Login (Authoritative & Secure Email/Password with Admin Role Enforcement)
  const handleSupabaseLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminEmail.trim() || !adminPassword) {
      toast.error("Please enter your administrator email and password.");
      return;
    }
    setIsAuthenticating(true);
    try {
      const res = await adminLoginServerFn({
        data: {
          email: adminEmail.trim(),
          password: adminPassword,
        },
      });

      if (res.success && res.token) {
        sessionStorage.setItem("mshaies_admin_token", res.token);
        sessionStorage.setItem(AUTH_SESSION_KEY, "true");
        localStorage.removeItem("mshaies_admin_token");
        localStorage.removeItem(AUTH_SESSION_KEY);
        const authedEmail = res.user?.email || adminEmail.trim();
        sessionStorage.setItem("mshaies_admin_email", authedEmail);
        setCurrentAdminEmail(authedEmail);
        setIsAuthenticated(true);
        refreshDataFromServer(true);
        setAdminPassword("");
        toast.success(`Authenticated as administrator (${authedEmail})`);
      } else {
        toast.error(res.error || "Authentication failed. Check your Supabase credentials.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Login request failed. Check server connection.");
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    sessionStorage.removeItem(AUTH_SESSION_KEY);
    sessionStorage.removeItem("mshaies_admin_token");
    sessionStorage.removeItem("mshaies_admin_email");
    localStorage.removeItem(AUTH_SESSION_KEY);
    localStorage.removeItem("mshaies_admin_token");
    localStorage.removeItem("mshaies_admin_email");
    setAdminPassword("");
    toast.info("Admin console securely locked.");
  };

  // Save Store Settings & Sync to Supabase Database
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [lastSavedStatus, setLastSavedStatus] = useState<string | null>(null);
  const handleSaveSettings = async (e?: React.SyntheticEvent) => {
    if (e) e.preventDefault();
    setIsSavingSettings(true);
    const toastId = toast.loading("Saving changes to Supabase database...");
    try {
      const payload = { ...settingsForm };
      const hasCustomGraphic = hasCustomHeroBannerGraphic(payload.heroBannerImage);
      if (
        Array.isArray(payload.promotionalSlides) &&
        payload.promotionalSlides.length === 0 &&
        !hasCustomGraphic &&
        payload.heroBannerDisplayMode === "slides"
      ) {
        payload.heroBannerActive = false;
      }
      if (
        Array.isArray(payload.announcementItems) &&
        payload.announcementItems.length === 0 &&
        !payload.announcementText
      ) {
        payload.announcementActive = false;
      }
      const res = await updateSettings(payload);
      if (res.success) {
        const timeStr = new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" });
        setLastSavedStatus(`Saved to Supabase at ${timeStr}`);
        toast.success(`✓ All changes saved to Supabase database successfully! (${timeStr})`, { id: toastId });
        setSettingsForm(payload);
        await refreshDataFromServer(true);
      } else {
        toast.error(res.error || "Failed to save changes to database. Please check your admin session.", { id: toastId });
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to save changes to database.", { id: toastId });
    } finally {
      setIsSavingSettings(false);
    }
  };

  // Stats Calculations (Exclude Cancelled & Returned orders so revenue stays accurate)
  const activeOrders = orders.filter(
    (o) => o.orderStatus !== "Cancelled" && o.orderStatus !== "Returned"
  );
  const totalRevenue = activeOrders.reduce((a, b) => a + b.total, 0);
  const totalDiscountsGiven = activeOrders.reduce((a, b) => a + (b.discountAmount || 0), 0);

  const handleSaveNewProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProduct.name || !newProduct.price) {
      toast.error("Please provide a product title and price.");
      return;
    }

    const toastId = toast.loading(`Saving "${newProduct.name}" to Supabase catalog...`);

    const baseNewImages = (newProduct.images && newProduct.images.length > 0)
      ? newProduct.images
      : [newProduct.image || "/product-box.jpg"];
    const finalNewImages = newGalleryUrlInput.trim() && baseNewImages.length < 5
      ? [...(baseNewImages.length === 1 && baseNewImages[0] === "/product-box.jpg" ? [] : baseNewImages), newGalleryUrlInput.trim()]
      : baseNewImages;

    const res = await addProduct({
      name: newProduct.name,
      price: Number(newProduct.price),
      category: newProduct.category,
      volume: newProduct.volume,
      stock: Number(newProduct.stock),
      tagline: newProduct.tagline || "Hand-poured luxury signature perfume.",
      notes: newProduct.notes || "Oud · Amber · Rose",
      topNotes: newProduct.topNotes,
      heartNotes: newProduct.heartNotes,
      baseNotes: newProduct.baseNotes,
      image: finalNewImages[0] || "/product-box.jpg",
      images: finalNewImages,
      description: newProduct.description,
      isFeatured: newProduct.isFeatured,
      gender: newProduct.gender,
      longevityHours: Number(newProduct.longevityHours || 18),
      sillageRating: newProduct.sillageRating,
      fragranceFamily: newProduct.fragranceFamily as any,
      inspiredBy: newProduct.inspiredBy,
      samplePrice: Number(newProduct.samplePrice || 650),
      batchNumber: newProduct.batchNumber || "MSH-2026-B1",
      availableSizes: newProduct.availableSizes,
    });

    if (res.success) {
      toast.success(`Successfully added "${newProduct.name}" to catalog!`, { id: toastId });
      setNewGalleryUrlInput("");
      setShowAddModal(false);
      await refreshDataFromServer(true);
      setNewProduct({
        name: "",
        price: 12000,
        category: "Attars",
        volume: "12ml Pure Attar",
        stock: 20,
        tagline: "",
        notes: "",
        topNotes: "",
        heartNotes: "",
        baseNotes: "",
        image: "/product-box.jpg",
        images: ["/product-box.jpg"],
        description: "",
        isFeatured: true,
        gender: "Unisex",
        longevityHours: 18,
        sillageRating: "Strong",
        fragranceFamily: "Woody Oud",
        inspiredBy: "",
        samplePrice: 650,
        batchNumber: "MSH-2026-B1",
        availableSizes: ["6ml", "12ml", "50ml"],
      });
      refreshDataFromServer();
    } else {
      toast.error(res.error || "Failed to save product to Supabase.", { id: toastId });
      if (res.error?.includes("token") || res.error?.includes("authorization") || res.error?.includes("Unauthorized") || res.error?.includes("sign in")) {
        setIsAuthenticated(false);
      }
    }
  };

  // Download CSV Template for Bulk Upload
  const handleDownloadCsvTemplate = () => {
    const headers = "Name,Price,Category,Volume,Stock,Tagline,Notes,TopNotes,HeartNotes,BaseNotes,Gender,LongevityHours,SillageRating,FragranceFamily,InspiredBy,SamplePrice,BatchNumber\n";
    const sample1 = 'Amber Al-Miraj,14500,Attars,12ml Pure Attar,25,"A majestic royal amber accord","Amber · Taif Rose · Sandalwood","Bergamot, Taif Rose","Dry Amber, Frankincense","Mysore Sandalwood, Musk",Unisex,20,Strong,Floral Amber,"Inspired by Amouage & Roja Amber",650,MSH-2026-B1\n';
    const sample2 = 'Bleu Sultan Extrait,16500,Perfumes,50ml Extrait,15,"Cool crystalline aquatic ozone","Ozone · Grapefruit · Cedarwood","Grapefruit, Mint, Pink Pepper","Nutmeg, Jasmine, Ginger","Incense, Cedarwood, Patchouli",Men,16,Enormous,Fresh Citrus,"Inspired by Bleu de Chanel Parfum",750,MSH-2026-B2\n';
    const csvContent = headers + sample1 + sample2;
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "mshaies_fragrance_bulk_import_template.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Downloaded CSV bulk import template!");
  };

  // Process Bulk CSV Input
  const handleProcessBulkCsv = async () => {
    if (!bulkCsvInput.trim()) {
      toast.error("Please paste or upload CSV text.");
      return;
    }

    try {
      const lines = bulkCsvInput.trim().split("\n");
      if (lines.length < 2) {
        toast.error("CSV must have a header row and at least 1 product row.");
        return;
      }

      // Simple CSV parser supporting quotes
      const parseCsvLine = (line: string) => {
        const result = [];
        let current = "";
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
          const char = line[i];
          if (char === '"') {
            inQuotes = !inQuotes;
          } else if (char === ',' && !inQuotes) {
            result.push(current.trim());
            current = "";
          } else {
            current += char;
          }
        }
        result.push(current.trim());
        return result;
      };

      const header = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
      const imported: Partial<Product>[] = [];

      for (let i = 1; i < lines.length; i++) {
        if (!lines[i].trim()) continue;
        const row = parseCsvLine(lines[i]);
        const getVal = (key: string) => {
          const idx = header.findIndex((h) => h.includes(key));
          return idx >= 0 ? row[idx] : "";
        };

        const name = getVal("name");
        const price = Number(getVal("price"));
        if (!name || isNaN(price) || price <= 0) continue;

        imported.push({
          name,
          price,
          category: getVal("category") || "Attars",
          volume: getVal("volume") || "12ml Pure Attar",
          stock: Number(getVal("stock") || 15),
          tagline: getVal("tagline") || "Hand-poured signature fragrance.",
          notes: getVal("notes") || "Oud · Amber · Rose",
          topNotes: getVal("top") || "Bergamot, Fresh Saffron",
          heartNotes: getVal("heart") || "Damask Rose, Frankincense",
          baseNotes: getVal("base") || "Aged Cambodian Oud, Amber",
          gender: (getVal("gender") as any) || "Unisex",
          longevityHours: Number(getVal("longevity") || 18),
          sillageRating: (getVal("sillage") as any) || "Strong",
          fragranceFamily: (getVal("family") as any) || "Woody Oud",
          inspiredBy: getVal("inspired"),
          samplePrice: Number(getVal("sample") || 650),
          batchNumber: getVal("batch") || `MSH-2026-IMP${i}`,
          image: "/product-box.jpg",
          description: "Artisan hand-poured pure luxury flacon.",
          isFeatured: true,
        });
      }

      if (imported.length === 0) {
        toast.error("No valid products detected. Please check CSV formatting.");
        return;
      }

      const res = await bulkImportProducts(imported);
      if (res.error) {
        toast.error(res.error);
      } else {
        toast.success(`Successfully imported ${res.count} fragrances into inventory!`);
        setBulkCsvInput("");
        setShowBulkModal(false);
        refreshDataFromServer();
      }
    } catch (err: any) {
      toast.error(`CSV Parsing error: ${err.message || "Invalid CSV"}`);
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCoupon.code.trim()) {
      toast.error("Please enter a coupon code.");
      return;
    }

    if (newCoupon.type === "percent" && (Number(newCoupon.value) <= 0 || Number(newCoupon.value) > 100)) {
      toast.error("Please enter a valid percentage discount between 1% and 100%.");
      return;
    }

    if (newCoupon.type === "flat" && Number(newCoupon.value) <= 0) {
      toast.error("Please enter a valid discount amount greater than ₨ 0.");
      return;
    }

    const defaultDesc =
      newCoupon.type === "percent"
        ? `${newCoupon.value}% OFF Entire Order`
        : newCoupon.type === "flat"
        ? `Flat ₨ ${Number(newCoupon.value).toLocaleString()} OFF Order`
        : "Free Nationwide Shipping";

    const toastId = toast.loading("Saving coupon to database...");
    const res = await addCoupon({
      code: newCoupon.code.toUpperCase().trim(),
      type: newCoupon.type,
      value: newCoupon.type === "shipping" ? 0 : Number(newCoupon.value),
      minOrder: Number(newCoupon.minOrder) || 0,
      maxUses: Number(newCoupon.maxUses) || undefined,
      expiryDate: newCoupon.expiryDate || undefined,
      description: newCoupon.description.trim() || defaultDesc,
      isActive: true,
    });

    if (!res.success) {
      toast.error(res.error || "Could not save coupon to database.", { id: toastId });
      return;
    }

    toast.success(`Your changes are saved! Promo code ${newCoupon.code.toUpperCase()} is live in the database.`, { id: toastId });
    setNewCoupon({
      code: "",
      type: "percent",
      value: 15,
      minOrder: 0,
      maxUses: 100,
      expiryDate: "2026-12-31",
      description: "",
    });
  };

  const handleSaveEditedCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCoupon) return;
    if (!editingCoupon.code.trim()) {
      toast.error("Coupon code cannot be empty.");
      return;
    }

    if (editingCoupon.type === "percent" && (Number(editingCoupon.value) <= 0 || Number(editingCoupon.value) > 100)) {
      toast.error("Please enter a valid percentage discount between 1% and 100%.");
      return;
    }

    if (editingCoupon.type === "flat" && Number(editingCoupon.value) <= 0) {
      toast.error("Please enter a valid discount amount greater than ₨ 0.");
      return;
    }

    const defaultDesc =
      editingCoupon.type === "percent"
        ? `${editingCoupon.value}% OFF Entire Order`
        : editingCoupon.type === "flat"
        ? `Flat ₨ ${Number(editingCoupon.value).toLocaleString()} OFF Order`
        : "Free Nationwide Shipping";

    const toastId = toast.loading("Saving coupon changes to database...");
    const res = await updateCoupon(editingCoupon.id, {
      code: editingCoupon.code.toUpperCase().trim(),
      type: editingCoupon.type,
      value: editingCoupon.type === "shipping" ? 0 : Number(editingCoupon.value),
      minOrder: Number(editingCoupon.minOrder) || 0,
      maxUses: Number(editingCoupon.maxUses) || undefined,
      expiryDate: editingCoupon.expiryDate || undefined,
      description: editingCoupon.description?.trim() || defaultDesc,
      isActive: editingCoupon.isActive,
    });

    if (!res.success) {
      toast.error(res.error || "Could not update coupon in database.", { id: toastId });
      return;
    }

    toast.success(`Your changes are saved! Coupon ${editingCoupon.code.toUpperCase()} updated in database.`, { id: toastId });
    setEditingCoupon(null);
  };

  const handleGenerateVIPBatch = async () => {
    const prefixes = ["VIP", "EID", "LUXE", "MAISON"];
    const toastId = toast.loading("Saving 5 VIP vouchers to database...");
    let savedCount = 0;
    for (let i = 0; i < 5; i++) {
      const code = `${prefixes[Math.floor(Math.random() * prefixes.length)]}-${Math.floor(1000 + Math.random() * 9000)}`;
      const res = await addCoupon({
        code,
        type: "percent",
        value: 20,
        minOrder: 5000,
        maxUses: 1,
        expiryDate: "2026-12-31",
        description: "Single-Use 20% OFF VIP Voucher",
        isActive: true,
      });
      if (res.success) savedCount++;
    }
    if (savedCount === 5) {
      toast.success("Your changes are saved! Generated 5 unique single-use VIP vouchers in database.", { id: toastId });
    } else if (savedCount > 0) {
      toast.warning(`Saved ${savedCount} of 5 VIP vouchers. Please try again for the rest.`, { id: toastId });
    } else {
      toast.error("Could not save VIP vouchers to database. Please re-sign in and try again.", { id: toastId });
    }
  };

  // Export Orders as CSV
  const handleExportCSV = () => {
    if (orders.length === 0) {
      toast.error("No orders to export.");
      return;
    }

    const headers = ["Order ID", "Date", "Customer Name", "Phone", "City", "Address", "Payment Method", "Items", "Subtotal", "Discount", "Total", "Status", "Courier", "Tracking"];
    const rows = orders.map((o) => [
      o.id,
      o.date,
      `"${o.customerName}"`,
      `"${o.phone}"`,
      `"${o.city}"`,
      `"${o.address.replace(/"/g, '""')}"`,
      o.paymentMethod,
      `"${o.items.map((i) => `${i.name} (x${i.qty})`).join(", ")}"`,
      o.subtotal,
      o.discountAmount || 0,
      o.total,
      o.orderStatus,
      o.courierName || "",
      o.trackingNumber || "",
    ]);

    const csvContent = [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `mshaies-orders-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Orders CSV exported successfully!");
  };

  // Specialized Bulk Courier Booking CSV (TCS Connect / Leopards CMS / Trax Format)
  const handleExportCourierCSV = () => {
    if (orders.length === 0) {
      toast.error("No orders to export for courier booking.");
      return;
    }

    const headers = [
      "Order_Ref_No",
      "Consignee_Name",
      "Consignee_Phone",
      "Destination_City",
      "Delivery_Address",
      "COD_Amount_PKR",
      "Total_Pieces",
      "Weight_Kg",
      "Fragrance_Summary",
      "Courier_Instructions"
    ];

    const rows = orders.map((o) => [
      o.id,
      `"${o.customerName.replace(/"/g, '""')}"`,
      `"${o.phone}"`,
      `"${o.city}"`,
      `"${o.address.replace(/"/g, '""')}"`,
      o.paymentMethod === "cod" ? o.total : 0,
      o.items.reduce((sum, item) => sum + item.qty, 0),
      "0.5",
      `"${o.items.map((i) => `${i.name} (${i.volume})`).join(" + ").replace(/"/g, '""')}"`,
      `"Handle with Care - Luxury Glass Bottle. Fragile item. Contact customer before delivery."`
    ]);

    const csvContent = [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `mshaies-courier-booking-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("TCS & Leopards courier bulk booking CSV downloaded!");
  };

  // Dispatch Confirmation & Auto WhatsApp Notification Trigger
  const handleConfirmDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchOrder) return;

    const toastId = toast.loading(`Saving dispatch for Order #${dispatchOrder.id}...`);
    const res = await updateOrderStatus(
      dispatchOrder.id,
      "Dispatched",
      courierNameInput,
      trackingNumberInput.trim()
    );
    if (!res.success) {
      toast.error(res.error || "Could not save dispatch status to database.", { id: toastId });
      return;
    }

    toast.success(`Your changes are saved! Order #${dispatchOrder.id} dispatched via ${courierNameInput}.`, { id: toastId });

    const cleanPhone = dispatchOrder.phone.replace(/[^0-9]/g, "");
    const formattedPhone = cleanPhone.startsWith("0") ? "92" + cleanPhone.slice(1) : cleanPhone;
    const trackingMsg = trackingNumberInput.trim() 
      ? `\n\n🚚 *Courier Service:* ${courierNameInput}\n🔢 *Tracking Number:* ${trackingNumberInput.trim()}\n📦 Your parcel is in transit and will arrive in 2-3 business days.`
      : `\n\n🚚 Your parcel is currently in transit via ${courierNameInput}.`;
    const message = `Assalam-o-Alaikum ${dispatchOrder.customerName},\n\nGreat news! Your luxury parcel *#${dispatchOrder.id}* from *M.shaies Fragrances* has been *DISPATCHED*!${trackingMsg}\n\n📄 View your official invoice: ${typeof window !== "undefined" ? window.location.origin : ""}/invoice/${dispatchOrder.id}\n\nThank you for choosing M.shaies Haute Parfumerie.\nWarm regards,\nMaison Concierge`;
    
    window.open(`https://wa.me/${formattedPhone}?text=${encodeURIComponent(message)}`, "_blank");

    setDispatchOrder(null);
    setTrackingNumberInput("");
  };

  // Duplicate Fragrance Product
  const handleDuplicateProduct = async (p: Product) => {
    const toastId = toast.loading(`Cloning ${p.name}...`);
    const res = await addProduct({
      name: `${p.name} (Special Edition)`,
      price: p.price,
      category: p.category,
      volume: p.volume,
      stock: 12,
      tagline: p.tagline,
      notes: p.notes,
      topNotes: p.topNotes,
      heartNotes: p.heartNotes,
      baseNotes: p.baseNotes,
      image: p.image,
      images: p.images ? [...p.images] : [p.image],
      accent: p.accent,
      description: p.description,
      isFeatured: false,
      gender: p.gender,
      longevityHours: p.longevityHours,
      sillageRating: p.sillageRating,
      seasonSuitability: p.seasonSuitability ? [...p.seasonSuitability] : undefined,
      occasionSuitability: p.occasionSuitability ? [...p.occasionSuitability] : undefined,
      inspiredBy: p.inspiredBy,
      fragranceFamily: p.fragranceFamily,
      layeringPairId: p.layeringPairId,
      samplePrice: p.samplePrice,
      batchNumber: `${p.batchNumber || "MSH-2026"}-SE`,
    });
    if (res.success) {
      toast.success(`Cloned ${p.name} as a new product edition in Supabase!`, { id: toastId });
      refreshDataFromServer();
    } else {
      toast.error(res.error || `Failed to clone ${p.name}`, { id: toastId });
    }
  };

  // Customer Directory Aggregation
  const customerMap = new Map<string, {
    key: string;
    phone: string;
    name: string;
    email: string;
    city: string;
    address: string;
    totalSpent: number;
    orderCount: number;
    lastOrderDate: string;
    orders: Order[];
  }>();

  (orders || []).forEach((o) => {
    if (!o) return;
    const rawPhone = String(o.phone || "");
    const rawName = String(o.customerName || "Customer");
    const key = rawPhone.replace(/[^0-9]/g, "") || rawName.toLowerCase().trim() || o.id || Math.random().toString();
    const city = String(o.city || "Other").trim();
    const total = Number(o.total) || 0;
    if (!customerMap.has(key)) {
      customerMap.set(key, {
        key,
        phone: rawPhone,
        name: rawName,
        email: String(o.email || ""),
        city,
        address: String(o.address || ""),
        totalSpent: total,
        orderCount: 1,
        lastOrderDate: o.date || new Date().toISOString().split("T")[0],
        orders: [o],
      });
    } else {
      const existing = customerMap.get(key)!;
      existing.totalSpent += total;
      existing.orderCount += 1;
      existing.orders.push(o);
    }
  });

  const uniqueCustomers = Array.from(customerMap.values()).sort((a, b) => b.totalSpent - a.totalSpent);

  const filteredCustomers = uniqueCustomers.filter((c) => {
    const matchesSearch = 
      (c.name || "").toLowerCase().includes(customerSearchQuery.toLowerCase()) ||
      (c.phone || "").toLowerCase().includes(customerSearchQuery.toLowerCase()) ||
      (c.city || "").toLowerCase().includes(customerSearchQuery.toLowerCase());

    const matchesSegment = 
      customerSegment === "all" ? true :
      customerSegment === "whales" ? c.totalSpent >= 15000 :
      customerSegment === "repeat" ? c.orderCount >= 2 :
      customerSegment === "new" ? c.orderCount === 1 : true;

    return matchesSearch && matchesSegment;
  });

  // Client LTV metrics
  const totalCustomerLTV = uniqueCustomers.reduce((acc, c) => acc + c.totalSpent, 0);
  const avgCustomerLTV = uniqueCustomers.length > 0 ? Math.round(totalCustomerLTV / uniqueCustomers.length) : 0;
  const repeatCustomerCount = uniqueCustomers.filter((c) => c.orderCount >= 2).length;
  const repeatRatePercent = uniqueCustomers.length > 0 ? Math.round((repeatCustomerCount / uniqueCustomers.length) * 100) : 0;

  // Regional Sales by City Breakdown
  const citySales = (orders || []).reduce((acc, o) => {
    if (!o) return acc;
    const city = String(o.city || "Other").trim();
    if (!acc[city]) acc[city] = { count: 0, revenue: 0 };
    acc[city].count += 1;
    acc[city].revenue += (Number(o.total) || 0);
    return acc;
  }, {} as Record<string, { count: number; revenue: number }>);

  const sortedCities = Object.entries(citySales).sort((a, b) => b[1].revenue - a[1].revenue);

  // --- Enhanced CRM Chart & Analytics Data ---
  // 1. Loyalty Tier Distribution (Pie / Donut Chart)
  const crmTierChartData = useMemo(() => {
    let royalVipCount = 0;
    let royalVipRev = 0;
    let goldCount = 0;
    let goldRev = 0;
    let silverCount = 0;
    let silverRev = 0;
    let newCount = 0;
    let newRev = 0;

    uniqueCustomers.forEach((c) => {
      if (c.totalSpent >= 30000) {
        royalVipCount++;
        royalVipRev += c.totalSpent;
      } else if (c.totalSpent >= 15000) {
        goldCount++;
        goldRev += c.totalSpent;
      } else if (c.totalSpent >= 7000) {
        silverCount++;
        silverRev += c.totalSpent;
      } else {
        newCount++;
        newRev += c.totalSpent;
      }
    });

    return [
      { name: "Royal VIP (₨ 30k+)", count: royalVipCount, revenue: royalVipRev, color: "#D4AF37" },
      { name: "Gold Tier (₨ 15k-30k)", count: goldCount, revenue: goldRev, color: "#F59E0B" },
      { name: "Silver Tier (₨ 7k-15k)", count: silverCount, revenue: silverRev, color: "#10B981" },
      { name: "Discovery (< ₨ 7k)", count: newCount, revenue: newRev, color: "#6366F1" },
    ].filter((t) => t.count > 0);
  }, [uniqueCustomers]);

  // 2. City Distribution Bar Chart
  const crmCityChartData = useMemo(() => {
    return sortedCities.slice(0, 6).map(([city, data]) => ({
      city,
      revenue: data.revenue,
      orders: data.count,
    }));
  }, [sortedCities]);

  // 3. Purchase Frequency & Lifecycle Retention
  const crmFrequencyChartData = useMemo(() => {
    const freqMap: Record<string, number> = {
      "1 Order": 0,
      "2 Orders": 0,
      "3 Orders": 0,
      "4+ Orders": 0,
    };
    uniqueCustomers.forEach((c) => {
      if (c.orderCount === 1) freqMap["1 Order"]++;
      else if (c.orderCount === 2) freqMap["2 Orders"]++;
      else if (c.orderCount === 3) freqMap["3 Orders"]++;
      else freqMap["4+ Orders"]++;
    });
    return Object.entries(freqMap).map(([tier, patrons]) => ({
      tier,
      patrons,
    }));
  }, [uniqueCustomers]);

  // 4. LTV Curve / Cohort Area Chart
  const crmLtvCurveData = useMemo(() => {
    const sortedByDate = [...(orders || [])]
      .filter(Boolean)
      .sort((a, b) => new Date(a.date || 0).getTime() - new Date(b.date || 0).getTime());
    let runningTotal = 0;
    const dateMap = new Map<string, number>();

    sortedByDate.forEach((o) => {
      runningTotal += (Number(o.total) || 0);
      const d = o.date ? String(o.date) : "2026-01-01";
      dateMap.set(d, runningTotal);
    });

    return Array.from(dateMap.entries()).map(([date, cumulative]) => ({
      date: date.length > 5 ? date.slice(5) : date,
      cumulativeLTV: cumulative,
    }));
  }, [orders]);

  const topCity = sortedCities.length > 0 ? sortedCities[0] : null;

  // CRM CSV Exporter
  const handleExportCrmCsv = () => {
    if (uniqueCustomers.length === 0) {
      toast.info("No customer profiles available to export.");
      return;
    }
    const headers = "Name,Phone,Email,City,Address,Total Spent (PKR),Orders Count,Loyalty Tier,Last Order Date\n";
    const rows = uniqueCustomers.map((c) => {
      const tier = c.totalSpent >= 30000 ? "Royal VIP" : c.totalSpent >= 15000 ? "Gold Tier" : c.totalSpent >= 7000 ? "Silver Tier" : "Discovery";
      return `"${c.name}","${c.phone}","${c.email || ""}","${c.city}","${(c.address || "").replace(/"/g, '""')}",${c.totalSpent},${c.orderCount},"${tier}","${c.lastOrderDate}"`;
    }).join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `mshaies-crm-patrons-${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(`Exported ${uniqueCustomers.length} luxury patron profiles to CSV!`);
  };

  // Filtered Orders Calculation
  const filteredOrders = (orders || []).filter((o) => {
    if (!o) return false;
    const matchesSearch = 
      String(o.id || "").toLowerCase().includes(orderSearchQuery.toLowerCase()) ||
      String(o.customerName || "").toLowerCase().includes(orderSearchQuery.toLowerCase()) ||
      String(o.phone || "").toLowerCase().includes(orderSearchQuery.toLowerCase()) ||
      String(o.city || "").toLowerCase().includes(orderSearchQuery.toLowerCase());
    const matchesStatus = orderStatusFilter === "All" || o.orderStatus === orderStatusFilter;
    return matchesSearch && matchesStatus;
  });

  // Full Store JSON Backup
  const handleDownloadBackup = () => {
    const jsonStr = exportAllStoreData();
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mshaies-store-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast.success("Full Store JSON backup downloaded!");
  };

  const handleRestoreBackup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!backupJsonInput.trim()) return;
    const success = importStoreData(backupJsonInput);
    if (success) {
      toast.success("Store database restored successfully!");
      setBackupJsonInput("");
    } else {
      toast.error("Invalid backup JSON format. Please verify the file.");
    }
  };

  // WhatsApp 1-Click Customer Alert
  const handleSendWhatsAppNotification = (order: Order) => {
    const cleanPhone = String(order.phone || "").replace(/[^0-9]/g, "");
    const formattedPhone = cleanPhone.startsWith("0") ? "92" + cleanPhone.slice(1) : cleanPhone;
    const trackingMsg = order.trackingNumber ? `\nTracking Number: *${order.trackingNumber}* via *${order.courierName || "Express Courier"}*.` : "";
    const paymentText = order.paymentMethod !== "cod"
      ? `\nPayment: *${(order.paymentMethod || "").toUpperCase()}* (${order.paymentStatus === "Paid" ? "✅ Verified & Paid" : "⏳ " + (order.paymentStatus || "Pending")})${order.transactionId ? `\nTransaction ID: *${order.transactionId}*` : ""}`
      : `\nPayment: *Cash on Delivery (COD)*`;
    const message = `Assalam-o-Alaikum ${order.customerName || "Customer"},\n\nThank you for choosing *M.shaies Fragrances*! Your order *#${order.id}* for *${formatPKR(order.total)}* has been *${order.orderStatus}*.${paymentText}${trackingMsg}\n\nView your official invoice here: ${typeof window !== "undefined" ? window.location.origin : "https://mshaiesfragrances.com"}/invoice/${order.id}\n\nWarm regards,\nMuhammad Shees — M.shaies Maison Concierge`;

    window.open(`https://wa.me/${formattedPhone}?text=${encodeURIComponent(message)}`, "_blank");
  };

  // Pre-formatted Marketing Broadcast Templates
  const MARKETING_TEMPLATES = [
    {
      title: "🌙 Ramadan & Eid Festive Campaign",
      text: `✨ *M.shaies Fragrances — Grand Eid Maison Privilege* ✨\n\nCelebrate the blessings of Eid with hand-poured pure attars & extrait perfumes. Enjoy *15% OFF* across our entire collection with code *${settings.announcementCode}*.\n\n👑 *Signature Highlights:*\n• Oud Al-Jamil (Aged Cambodian Oud)\n• Desert Gold (35% Extrait EDP)\n• Maison Royal Chronograph Watch\n\n🚚 *Free Express Nationwide Shipping over ${formatPKR(settings.freeShippingThreshold)}*\n👉 Order Online: ${typeof window !== "undefined" ? window.location.origin : "https://mshaiesfragrances.com"}/shop`,
    },
    {
      title: "👑 VIP Shaadi / Wedding Gift Offer",
      text: `⚜️ *M.shaies Fragrances — Luxury Wedding Edition* ⚜️\n\nLooking for an unforgettable signature fragrance for upcoming wedding festivities? Enjoy express delivery across Pakistan with every handcrafted bottle.\n\n💎 100% Alcohol-Free Pure Attars & 18K Gold Watches\n📦 Arrives in gold-embossed presentation boxes\n\n👉 Discover the Collection: ${typeof window !== "undefined" ? window.location.origin : "https://mshaiesfragrances.com"}/shop`,
    },
    {
      title: "⚡ 48-Hour Weekend Flash Deal",
      text: `⚡ *48-HOUR FLASH OFFER — M.SHAIES FRAGRANCES* ⚡\n\nUnlock flat discounts on our best-selling fragrances. Use code *${settings.announcementCode}* at checkout.\n\n💵 Cash on Delivery (COD) + JazzCash / Easypaisa accepted nationwide.\n👉 Grab yours before stock runs out: ${typeof window !== "undefined" ? window.location.origin : "https://mshaiesfragrances.com"}/shop`,
    }
  ];

  // --- MOUNTED LOADER (Prevents SSR Hydration Mismatch) ---
  if (!mounted) {
    return (
      <div className="min-h-screen pt-32 pb-20 flex flex-col items-center justify-center px-4 bg-background">
        <div className="max-w-md w-full rounded-3xl border border-gold/40 bg-card p-8 sm:p-10 shadow-[var(--shadow-luxe)] text-center space-y-6">
          <div className="size-20 rounded-full bg-pearl border-2 border-gold/50 flex items-center justify-center mx-auto shadow-md p-2">
            <img src="/logo-icon.png" alt="M.shaies" className="size-full object-contain" />
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-[0.25em] text-gold-deep font-semibold">
              M.shaies Haute Parfumerie
            </span>
            <h1 className="font-serif text-2xl sm:text-3xl text-ink mt-1">
              Staff Management Portal
            </h1>
            <p className="text-xs text-muted-foreground mt-2">
              Loading security console...
            </p>
          </div>
          <div className="size-6 border-2 border-gold border-t-transparent rounded-full animate-spin mx-auto" />
        </div>
      </div>
    );
  }

  // --- PASSWORD / AUTH SECURITY GATE ---
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen pt-32 pb-20 flex flex-col items-center justify-center px-4 bg-background">
        <div className="max-w-md w-full rounded-3xl border border-gold/40 bg-card p-8 sm:p-10 shadow-[var(--shadow-luxe)] text-center space-y-6">
          <div className="size-20 rounded-full bg-pearl border-2 border-gold/50 flex items-center justify-center mx-auto shadow-md p-2">
            <img src="/logo-icon.png" alt="M.shaies" className="size-full object-contain" />
          </div>

          <div>
            <span className="text-[10px] uppercase tracking-[0.25em] text-gold-deep font-semibold">
              M.shaies Haute Parfumerie
            </span>
            <h1 className="font-serif text-2xl sm:text-3xl text-ink mt-1">
              Admin Portal
            </h1>
            <p className="text-xs text-muted-foreground mt-2">
              Sign in with your verified administrator email &amp; password.
            </p>
          </div>

          {/* Supabase Primary Email & Password Authentication Form */}
          <form onSubmit={handleSupabaseLogin} className="space-y-4 pt-1 text-left">
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-muted-foreground font-semibold mb-1">
                Admin Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-gold-deep" />
                <input
                  type="email"
                  required
                  autoFocus
                  autoComplete="email"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="admin@mshaies.com"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-muted-foreground font-semibold mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-gold-deep" />
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none transition-colors"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isAuthenticating}
              className="w-full btn-gold btn-gold-hover py-3.5 rounded-full text-xs uppercase tracking-widest font-semibold flex items-center justify-center gap-2 disabled:opacity-50 mt-3 cursor-pointer shadow-md"
            >
              {isAuthenticating ? (
                <>
                  <div className="size-3.5 border-2 border-ink border-t-transparent rounded-full animate-spin" />
                  Verifying Admin Credentials...
                </>
              ) : (
                <>
                  <ShieldCheck className="size-4" />
                  Sign In to Admin Portal
                </>
              )}
            </button>
          </form>

          {/* Security Assurance Card */}
          <div className="p-3 rounded-xl bg-pearl border border-gold/25 text-[11px] text-muted-foreground flex items-center gap-2.5 text-left">
            <ShieldCheck className="size-4 text-gold-deep shrink-0" />
            <span>Secured via Supabase RBAC. Only accounts assigned the &apos;admin&apos; role are granted access.</span>
          </div>

          <div className="pt-1">
            <Link
              to="/"
              className="text-xs uppercase tracking-wider text-muted-foreground hover:text-ink inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="size-3" />
              Return to Public Store
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // --- AUTHENTICATED BUSINESS DASHBOARD ---
  return (
    <div className="pt-28 pb-20 bg-background min-h-screen">
      <div className="mx-auto max-w-[1650px] w-full px-4 sm:px-6 lg:px-8">
        
        {/* Admin Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
          <div className="flex items-center gap-3.5">
            <img src="/logo-icon.png" alt="M.shaies" className="size-12 rounded-2xl bg-pearl border border-gold/40 p-1.5 object-contain shadow-xs shrink-0" />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] uppercase tracking-[0.25em] text-gold-deep font-semibold px-2.5 py-0.5 rounded-full bg-pearl border border-gold/30">
                  M.shaies Commercial Suite
                </span>
                <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/30 font-semibold">
                  Console Active
                </span>
                <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-gold/15 text-gold-deep border border-gold/40 font-mono font-medium flex items-center gap-1">
                  <ShieldCheck className="size-3" />
                  {currentAdminEmail}
                </span>
              </div>
              <h1 className="font-serif text-2xl sm:text-3xl lg:text-4xl text-ink mt-0.5 tracking-tight">
                Business & Store Management
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleLogout}
              className="px-4 py-2 rounded-full border border-border text-xs uppercase tracking-wider text-muted-foreground hover:text-destructive hover:border-destructive/40 transition-colors flex items-center gap-1.5"
            >
              <Lock className="size-3.5" />
              Sign Out
            </button>
            <button
              onClick={handleDownloadBackup}
              className="px-4 py-2 rounded-full border border-border text-xs uppercase tracking-wider text-ink bg-card hover:border-gold transition-colors flex items-center gap-1.5 shadow-xs"
              title="Download full store backup JSON"
            >
              <Download className="size-3.5 text-gold-deep" />
              Backup Store (.JSON)
            </button>
            <button
              onClick={() => setShowAddModal(true)}
              className="btn-gold btn-gold-hover px-5 py-2.5 rounded-full text-xs uppercase tracking-wider font-semibold flex items-center gap-2 shadow-md"
            >
              <Plus className="size-4" />
              Add Product
            </button>
          </div>
        </div>

        {/* Commercial KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
          <div className="p-5 rounded-2xl bg-card border border-border/80 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider">Gross Sales Revenue</p>
              <p className="font-serif text-2xl sm:text-3xl text-ink font-bold mt-1">{formatPKR(totalRevenue)}</p>
            </div>
            <div className="size-11 rounded-full bg-emerald-500/10 border border-emerald-500/30 grid place-items-center">
              <DollarSign className="size-5 text-emerald-600" />
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-card border border-border/80 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider">Customer Orders</p>
              <p className="font-serif text-3xl text-ink font-bold mt-1">{orders.length} <span className="text-xs font-sans text-muted-foreground font-normal">orders</span></p>
            </div>
            <div className="size-11 rounded-full bg-pearl border border-gold/30 grid place-items-center">
              <Receipt className="size-5 text-gold-deep" />
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-card border border-border/80 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider">Active Promo Codes</p>
              <p className="font-serif text-3xl text-ink font-bold mt-1">{coupons.filter((c) => c.isActive).length} <span className="text-xs font-sans text-muted-foreground font-normal">active</span></p>
            </div>
            <div className="size-11 rounded-full bg-pearl border border-gold/30 grid place-items-center">
              <Percent className="size-5 text-gold-deep" />
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-card border border-border/80 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider">Discounts Saved</p>
              <p className="font-serif text-2xl text-ink font-bold mt-1">{formatPKR(totalDiscountsGiven)}</p>
            </div>
            <div className="size-11 rounded-full bg-amber-500/10 border border-amber-500/30 grid place-items-center">
              <Tag className="size-5 text-amber-600" />
            </div>
          </div>
        </div>

        {/* =============================================================== */}
        {/* 1-CLICK QUICK ACTIONS STRIP (Instant Access to Daily Tasks)     */}
        {/* =============================================================== */}
        <div className="mb-5 p-3.5 rounded-2xl bg-gradient-to-r from-card via-pearl/60 to-card border border-gold/40 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-gold-deep">
              Quick Actions:
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("orders")}
              className="px-3.5 py-1.5 rounded-xl bg-ink text-gold hover:bg-ink/90 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
            >
              <Receipt className="size-3.5" />
              <span>Orders & Print Slips ({orders.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("products");
                setShowAddModal(true);
              }}
              className="px-3.5 py-1.5 rounded-xl bg-gold text-ink hover:bg-gold-light text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
            >
              <Plus className="size-3.5" />
              <span>Add Product</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("banner")}
              className="px-3.5 py-1.5 rounded-xl border border-gold/50 bg-card hover:bg-gold/15 text-ink text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <ImageIcon className="size-3.5 text-gold-deep" />
              <span>Edit Banners</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("shipping")}
              className="px-3.5 py-1.5 rounded-xl border border-border bg-card hover:border-gold text-ink text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Truck className="size-3.5 text-gold-deep" />
              <span>Shipping ({formatPKR(settingsForm.standardShippingFee)})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("settings")}
              className="px-3.5 py-1.5 rounded-xl border border-border bg-card hover:border-gold text-ink text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <CreditCard className="size-3.5 text-gold-deep" />
              <span>Payments & Settings</span>
            </button>
          </div>
        </div>

        {/* =============================================================== */}
        {/* CLEAN 5-PILLAR NAVIGATION — Plain English & Zero Clutter        */}
        {/* =============================================================== */}
        {(() => {
          const TAB_DEPARTMENTS = [
            {
              id: "intelligence",
              label: "Overview",
              icon: TrendingUp,
              tabs: [
                { id: "analytics" as TabType, label: "Dashboard & Sales", icon: BarChart3 },
              ],
            },
            {
              id: "sales",
              label: "Orders & Shipping",
              icon: Receipt,
              tabs: [
                { id: "orders" as TabType, label: `Orders (${orders.length})`, icon: Receipt, count: orders.length },
                { id: "customers" as TabType, label: `Customers (${uniqueCustomers.length})`, icon: Users, count: uniqueCustomers.length },
                { id: "shipping" as TabType, label: "Delivery & Shipping", icon: Truck },
              ],
            },
            {
              id: "catalog",
              label: "Products & Stock",
              icon: Boxes,
              tabs: [
                { id: "products" as TabType, label: "Products & Pricing", icon: Tag },
                { id: "inventory" as TabType, label: "Stock & Inventory", icon: Boxes },
                { id: "categories" as TabType, label: "Categories", icon: Layers },
              ],
            },
            {
              id: "marketing",
              label: "Banners & Promos",
              icon: Megaphone,
              tabs: [
                { id: "banner" as TabType, label: "Website Banners Studio", icon: ImageIcon },
                { id: "coupons" as TabType, label: `Discount Codes (${coupons.length})`, icon: Percent, count: coupons.length },
                { id: "marketing" as TabType, label: "WhatsApp Broadcasts", icon: MessageCircle },
              ],
            },
            {
              id: "operations",
              label: "Settings & More",
              icon: SettingsIcon,
              tabs: [
                { id: "settings" as TabType, label: "Store & Payment Settings", icon: SettingsIcon },
                { id: "audit" as TabType, label: `Activity Logs (${auditLogs.length})`, icon: History, count: auditLogs.length },
                { id: "jobs" as TabType, label: `Careers (${jobs.length})`, icon: Briefcase, count: jobs.length },
              ],
            },
          ];

          const currentDept =
            TAB_DEPARTMENTS.find((d) => d.tabs.some((t) => t.id === activeTab)) || TAB_DEPARTMENTS[0];

          return (
            <div className="space-y-4 mb-8">
              {/* Tier 1: Department Pillars (Clean 5-Column Grid, Zero Side Scroll) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 p-1.5 rounded-2xl bg-card border border-border/80 shadow-xs">
                {TAB_DEPARTMENTS.map((dept) => {
                  const DeptIcon = dept.icon;
                  const isDeptActive = dept.tabs.some((t) => t.id === activeTab);
                  return (
                    <button
                      key={dept.id}
                      onClick={() => {
                        if (!isDeptActive) {
                          setActiveTab(dept.tabs[0].id);
                        }
                      }}
                      className={`py-2.5 px-3 rounded-xl text-xs uppercase tracking-wider font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                        isDeptActive
                          ? "bg-ink text-gold shadow-sm scale-[1.01]"
                          : "text-muted-foreground hover:text-ink hover:bg-pearl/60"
                      }`}
                    >
                      <DeptIcon className="size-4 text-gold-deep shrink-0" />
                      <span className="truncate">{dept.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Tier 2: Sub-Tabs for the Selected Department */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-1 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  {currentDept.tabs.map((tab) => {
                    const TabIcon = tab.icon;
                    const isSelected = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`px-4 py-2 rounded-full text-xs uppercase tracking-wider font-semibold transition-all flex items-center gap-2 cursor-pointer ${
                          isSelected
                            ? "bg-gold text-ink font-bold shadow-sm shadow-gold/20 scale-[1.02]"
                            : "bg-card border border-border/70 text-muted-foreground hover:text-ink hover:border-gold/40"
                        }`}
                      >
                        <TabIcon className="size-3.5" />
                        <span>{tab.label}</span>
                        {typeof tab.count === "number" && (
                          <span
                            className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                              isSelected ? "bg-ink/20 text-ink" : "bg-muted text-muted-foreground"
                            }`}
                          >
                            {tab.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Quick Switch Dropdown for Instant Access to All Tabs */}
                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold hidden sm:inline-block">
                    Quick Jump:
                  </span>
                  <select
                    value={activeTab}
                    onChange={(e) => setActiveTab(e.target.value as TabType)}
                    className="px-3 py-1.5 rounded-xl border border-border/80 bg-card text-ink text-xs uppercase tracking-wider font-semibold focus:border-gold focus:outline-none cursor-pointer"
                  >
                    <optgroup label="Executive Intelligence">
                      <option value="analytics">Smart Analytics Hub</option>
                    </optgroup>
                    <optgroup label="Catalog & Stock">
                      <option value="inventory">Smart Inventory</option>
                      <option value="products">Products & Pricing</option>
                      <option value="categories">Categories</option>
                    </optgroup>
                    <optgroup label="Sales & Fulfillment">
                      <option value="orders">Orders & Dispatch ({orders.length})</option>
                      <option value="customers">VIP Clients ({uniqueCustomers.length})</option>
                      <option value="shipping">Shipping Rates</option>
                    </optgroup>
                    <optgroup label="Marketing & Growth">
                      <option value="coupons">Discount Generator ({coupons.length})</option>
                      <option value="banner">Top Announcement Bar & Banners</option>
                      <option value="marketing">WhatsApp Broadcasts</option>
                    </optgroup>
                    <optgroup label="Careers & Hiring">
                      <option value="jobs">Artisanal Job Postings ({jobs.length})</option>
                    </optgroup>
                    <optgroup label="Store Operations">
                      <option value="settings">Security & Store Settings</option>
                      <option value="audit">Audit Trail ({auditLogs.length})</option>
                    </optgroup>
                  </select>
                </div>
              </div>
            </div>
          );
        })()}

        {/* TAB 0: Smart & Advanced Analytics Hub */}
        {activeTab === "analytics" && (
          <AnalyticsDashboardView
            orders={orders}
            products={products}
            coupons={coupons}
            uniqueCustomers={uniqueCustomers}
            setActiveTab={setActiveTab}
          />
        )}

        {/* TAB 1: Smart Inventory & Olfactory Vault */}
        {activeTab === "inventory" && (() => {
          const fragranceProducts = (products || []).filter((p) => !isWatchProduct(p));
          const watchProducts = (products || []).filter((p) => isWatchProduct(p));

          const totalLiquidMl = fragranceProducts.reduce((acc, p) => {
            const ml = extractVolumeInMl(p.volume);
            return acc + (ml * (p.stock || 0));
          }, 0);

          const attarLiquidMl = fragranceProducts
            .filter((p) => (p.category || "").toLowerCase().includes("attar"))
            .reduce((acc, p) => acc + (extractVolumeInMl(p.volume) * (p.stock || 0)), 0);

          const extraitLiquidMl = fragranceProducts
            .filter((p) => !(p.category || "").toLowerCase().includes("attar"))
            .reduce((acc, p) => acc + (extractVolumeInMl(p.volume) * (p.stock || 0)), 0);

          const totalBottles = fragranceProducts.reduce((acc, p) => acc + (p.stock || 0), 0);
          const totalWatches = watchProducts.reduce((acc, p) => acc + (p.stock || 0), 0);

          const bottles3ml = fragranceProducts
            .filter((p) => (p.volume || "").toLowerCase().includes("3ml"))
            .reduce((acc, p) => acc + (p.stock || 0), 0);
          const bottles6ml = fragranceProducts
            .filter((p) => (p.volume || "").toLowerCase().includes("6ml"))
            .reduce((acc, p) => acc + (p.stock || 0), 0);
          const bottles12ml = fragranceProducts
            .filter((p) => (p.volume || "").toLowerCase().includes("12ml"))
            .reduce((acc, p) => acc + (p.stock || 0), 0);
          const bottles50ml = fragranceProducts
            .filter((p) => (p.volume || "").toLowerCase().includes("50ml"))
            .reduce((acc, p) => acc + (p.stock || 0), 0);

          const totalBoxes = (packagingBoxes || []).reduce((acc, b) => acc + (b.stock || 0), 0);
          const presentationBoxes = (packagingBoxes || [])
            .filter((b) => b.category !== "shipping")
            .reduce((acc, b) => acc + (b.stock || 0), 0);
          const shippingBoxes = (packagingBoxes || [])
            .filter((b) => b.category === "shipping")
            .reduce((acc, b) => acc + (b.stock || 0), 0);
          const totalUnitsToBox = totalBottles + totalWatches;
          const boxCoverageRatio = totalUnitsToBox > 0 ? Math.round((presentationBoxes / totalUnitsToBox) * 100) : 100;

          // Filter products based on category tab & search query
          const filteredItems = (products || []).filter((p) => {
            const isW = isWatchProduct(p);
            if (inventoryCategoryFilter === "fragrances" && isW) return false;
            if (inventoryCategoryFilter === "watches" && !isW) return false;
            if (inventoryCategoryFilter === "boxes") return false;

            if (!inventorySearchQuery.trim()) return true;
            const q = inventorySearchQuery.toLowerCase();
            return (
              p.name.toLowerCase().includes(q) ||
              (p.category || "").toLowerCase().includes(q) ||
              (p.notes || "").toLowerCase().includes(q) ||
              (p.volume || "").toLowerCase().includes(q)
            );
          });

          const filteredBoxes = (packagingBoxes || []).filter((b) => {
            if (inventoryCategoryFilter === "fragrances" || inventoryCategoryFilter === "watches") return false;
            if (!inventorySearchQuery.trim()) return true;
            const q = inventorySearchQuery.toLowerCase();
            return (
              b.name.toLowerCase().includes(q) ||
              b.suitableFor.toLowerCase().includes(q) ||
              b.material.toLowerCase().includes(q)
            );
          });

          const getBoxMatch = (p: Product) => {
            if (isWatchProduct(p)) return packagingBoxes.find((b) => b.category === "watch");
            const vol = (p.volume || "").toLowerCase();
            if (vol.includes("12ml")) return packagingBoxes.find((b) => b.id === "box-attar-12ml");
            if (vol.includes("6ml")) return packagingBoxes.find((b) => b.id === "box-attar-6ml");
            if (vol.includes("50ml")) return packagingBoxes.find((b) => b.id === "box-spray-50ml");
            if (vol.includes("3ml") || vol.includes("sample")) return packagingBoxes.find((b) => b.id === "box-discovery-slide");
            return packagingBoxes.find((b) => b.category === "attar") || packagingBoxes[0];
          };

          return (
            <div className="space-y-8">
              {/* 1. Header Toolbar */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-3xl bg-card border border-border/80 shadow-sm">
                <div>
                  <div className="flex items-center gap-2.5">
                    <div className="size-10 rounded-2xl bg-gold/15 border border-gold/40 grid place-items-center text-gold-deep">
                      <Boxes className="size-5" />
                    </div>
                    <div>
                      <h2 className="font-serif text-2xl text-ink font-bold">
                        Smart Stock & Olfactory Vault
                      </h2>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Track pure fragrance liquid volume (ml), finished flacon bottles, luxury timepieces, and presentation packaging boxes.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {/* Search Bar */}
                  <div className="relative">
                    <Search className="size-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <input
                      type="text"
                      value={inventorySearchQuery}
                      onChange={(e) => setInventorySearchQuery(e.target.value)}
                      placeholder="Search perfume, ml, watch, box..."
                      className="pl-8 pr-3 py-1.5 rounded-full border border-border/80 bg-background text-xs text-ink focus:border-gold focus:outline-none w-56 sm:w-64"
                    />
                    {inventorySearchQuery && (
                      <button
                        onClick={() => setInventorySearchQuery("")}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-ink text-xs"
                      >
                        ×
                      </button>
                    )}
                  </div>

                  <button
                    onClick={() => setShowAddModal(true)}
                    className="btn-gold btn-gold-hover px-4 py-2 rounded-full text-xs uppercase tracking-wider font-semibold flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <Plus className="size-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>
              </div>

              {/* 2. Four Luxury Metric Pillar Cards: ml, Bottles, Watches, Boxes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Pillar 1: Pure Fragrance Liquid (ml) */}
                <div className="p-5 rounded-3xl bg-card border border-border/80 shadow-xs flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                      Fragrance Liquid (ml)
                    </span>
                    <div className="size-9 rounded-xl bg-sky-500/10 border border-sky-500/20 grid place-items-center text-sky-600">
                      <Droplets className="size-4.5" />
                    </div>
                  </div>
                  <div className="mt-3">
                    <p className="font-serif text-3xl font-bold text-ink leading-tight">
                      {totalLiquidMl.toLocaleString()} <span className="text-sm font-sans font-medium text-gold-deep">ml</span>
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-1 font-medium">
                      Attars: {attarLiquidMl.toLocaleString()} ml · Extraits: {extraitLiquidMl.toLocaleString()} ml
                    </p>
                    <div className="h-1.5 w-full rounded-full bg-muted mt-2 overflow-hidden">
                      <div className="h-full bg-sky-500 rounded-full" style={{ width: "85%" }} />
                    </div>
                  </div>
                </div>

                {/* Pillar 2: Finished Flacons & Bottles */}
                <div className="p-5 rounded-3xl bg-card border border-border/80 shadow-xs flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                      Finished Bottled Flacons
                    </span>
                    <div className="size-9 rounded-xl bg-gold/15 border border-gold/30 grid place-items-center text-gold-deep">
                      <Package className="size-4.5" />
                    </div>
                  </div>
                  <div className="mt-3">
                    <p className="font-serif text-3xl font-bold text-ink leading-tight">
                      {totalBottles} <span className="text-sm font-sans font-medium text-muted-foreground">bottles</span>
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-1 font-medium">
                      12ml: {bottles12ml} · 6ml: {bottles6ml} · 50ml: {bottles50ml} · 3ml: {bottles3ml}
                    </p>
                    <div className="h-1.5 w-full rounded-full bg-muted mt-2 overflow-hidden">
                      <div className="h-full bg-gold rounded-full" style={{ width: `${Math.min(100, (totalBottles / 200) * 100)}%` }} />
                    </div>
                  </div>
                </div>

                {/* Pillar 3: Horology Timepieces */}
                <div className="p-5 rounded-3xl bg-card border border-border/80 shadow-xs flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                      Horology Timepieces
                    </span>
                    <div className="size-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 grid place-items-center text-emerald-600">
                      <Clock className="size-4.5" />
                    </div>
                  </div>
                  <div className="mt-3">
                    <p className="font-serif text-3xl font-bold text-ink leading-tight">
                      {totalWatches} <span className="text-sm font-sans font-medium text-muted-foreground">watches</span>
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-1 font-medium">
                      {watchProducts.length} Editions · 18K Gold, Steel & Leather
                    </p>
                    <div className="h-1.5 w-full rounded-full bg-muted mt-2 overflow-hidden">
                      <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${Math.min(100, (totalWatches / 40) * 100)}%` }} />
                    </div>
                  </div>
                </div>

                {/* Pillar 4: Presentation & Shipping Boxes */}
                <div className="p-5 rounded-3xl bg-card border border-border/80 shadow-xs flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                      Packaging & Gift Boxes
                    </span>
                    <div className="size-9 rounded-xl bg-amber-500/10 border border-amber-500/20 grid place-items-center text-amber-600">
                      <Gift className="size-4.5" />
                    </div>
                  </div>
                  <div className="mt-3">
                    <p className="font-serif text-3xl font-bold text-ink leading-tight">
                      {totalBoxes} <span className="text-sm font-sans font-medium text-muted-foreground">boxes</span>
                    </p>
                    <div className="flex items-center justify-between mt-1 text-[10px]">
                      <span className="text-muted-foreground">{presentationBoxes} Gift · {shippingBoxes} Courier</span>
                      <span className={`font-bold ${boxCoverageRatio >= 100 ? "text-emerald-600" : "text-amber-600"}`}>
                        {boxCoverageRatio}% Coverage
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-muted mt-2 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${boxCoverageRatio >= 100 ? "bg-emerald-500" : "bg-amber-500"}`}
                        style={{ width: `${Math.min(100, boxCoverageRatio)}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. Category Filter Tabs */}
              <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl bg-card border border-border/80 shadow-xs">
                {(
                  [
                    { id: "all", label: `All Assets (${products.length + packagingBoxes.length})`, icon: Boxes },
                    { id: "fragrances", label: `🧴 Fragrances by ml & Bottles (${fragranceProducts.length})`, icon: Droplets },
                    { id: "watches", label: `⌚ Luxury Watches (${watchProducts.length})`, icon: Clock },
                    { id: "boxes", label: `🎁 Presentation & Courier Boxes (${packagingBoxes.length})`, icon: Gift },
                  ] as const
                ).map((tab) => {
                  const isSelected = inventoryCategoryFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setInventoryCategoryFilter(tab.id)}
                      className={`px-4 py-2 rounded-xl text-xs uppercase tracking-wider font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        isSelected
                          ? "bg-ink text-gold shadow-sm scale-102"
                          : "text-muted-foreground hover:text-ink hover:bg-pearl/60"
                      }`}
                    >
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* 4. Fragrance & Watches Stock Table (when not only boxes) */}
              {inventoryCategoryFilter !== "boxes" && (
                <div className="rounded-3xl border border-border/80 bg-card overflow-hidden shadow-sm">
                  <div className="p-6 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="font-serif text-xl text-ink font-bold flex items-center gap-2">
                        <span>Fragrances & Timepieces Vault</span>
                        <span className="text-xs font-sans font-semibold text-muted-foreground">
                          ({filteredItems.length} items)
                        </span>
                      </h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Specific liquid volume in milliliters (ml), unit flacon count, and assigned presentation coffret.
                      </p>
                    </div>

                    <div className="flex items-center gap-3 text-xs font-semibold">
                      <span className="flex items-center gap-1.5 text-sky-700">
                        <span className="size-2 rounded-full bg-sky-500" />
                        Liquid Volume (ml)
                      </span>
                      <span className="flex items-center gap-1.5 text-amber-700">
                        <span className="size-2 rounded-full bg-amber-500" />
                        Matched Packaging Box
                      </span>
                    </div>
                  </div>

                  <div className="w-full overflow-hidden">
                    <table className="w-full text-left text-xs table-auto">
                      <thead>
                        <tr className="border-b border-border bg-muted/40 uppercase tracking-wider text-[10px] text-muted-foreground">
                          <th className="py-3 px-4 w-[32%]">Product & Flacon</th>
                          <th className="py-3 px-4 w-[18%]">Liquid Volume (ml)</th>
                          <th className="py-3 px-4 w-[20%]">Matched Packaging</th>
                          <th className="py-3 px-4 w-[13%]">Stock in Vault</th>
                          <th className="py-3 px-4 w-[8%]">Status</th>
                          <th className="py-3 px-4 w-[9%] text-right">Quick Restock</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/40">
                        {filteredItems.map((p) => {
                          const isWatch = isWatchProduct(p);
                          const mlPerUnit = extractVolumeInMl(p.volume);
                          const totalProductMl = (p.stock || 0) * mlPerUnit;
                          const matchedBox = getBoxMatch(p);

                          const isOut = (p.stock || 0) <= 0;
                          const isLow = (p.stock || 0) > 0 && (p.stock || 0) <= (isWatch ? 3 : 5);

                          return (
                            <tr key={p.id} className="hover:bg-muted/20 transition-colors">
                              {/* Product Thumbnail, Name, Format & Category */}
                              <td className="py-3.5 px-4">
                                <div className="flex items-center gap-3">
                                  <img
                                    src={p.image}
                                    alt={p.name}
                                    className="size-10 rounded-xl object-contain bg-pearl border border-gold/30 p-0.5 shrink-0 shadow-2xs"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <p className="font-serif text-sm font-bold text-ink leading-tight">
                                        {p.name}
                                      </p>
                                      <span className="px-1.5 py-0.5 rounded text-[9px] uppercase font-bold tracking-wider bg-pearl border border-border text-ink">
                                        {p.category}
                                      </span>
                                    </div>
                                    <p className="text-[11px] font-semibold text-gold-deep mt-0.5">
                                      {p.volume}
                                    </p>
                                    <p className="text-[10px] text-muted-foreground truncate max-w-[260px]">
                                      {p.notes || p.tagline}
                                    </p>
                                  </div>
                                </div>
                              </td>

                              {/* Specific Liquid in Milliliters (ml) */}
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                {isWatch ? (
                                  <div>
                                    <span className="text-[11px] font-semibold text-emerald-700 block whitespace-nowrap">
                                      Timepiece Asset
                                    </span>
                                    <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                                      Sapphire Glass & Steel
                                    </span>
                                  </div>
                                ) : (
                                  <div>
                                    <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                                      <span className="font-serif font-bold text-sm text-sky-700">
                                        {totalProductMl.toLocaleString()} ml
                                      </span>
                                      <span className="text-[10px] text-muted-foreground font-mono">
                                        ({mlPerUnit} ml/btl)
                                      </span>
                                    </div>
                                    <div className="h-1.5 w-24 max-w-full rounded-full bg-muted mt-1.5 overflow-hidden">
                                      <div
                                        className="h-full bg-sky-500 rounded-full"
                                        style={{ width: `${Math.min(100, Math.max(10, (totalProductMl / 300) * 100))}%` }}
                                      />
                                    </div>
                                  </div>
                                )}
                              </td>

                              {/* Matched Box Packaging */}
                              <td className="py-3.5 px-4">
                                {matchedBox ? (
                                  <div>
                                    <p className="font-semibold text-ink text-xs flex items-center gap-1.5">
                                      <Box className="size-3 text-gold-deep shrink-0" />
                                      <span className="truncate">{matchedBox.name}</span>
                                    </p>
                                    <p className="text-[10px] text-muted-foreground mt-0.5 whitespace-nowrap">
                                      {matchedBox.stock} boxes in stock
                                    </p>
                                  </div>
                                ) : (
                                  <span className="text-muted-foreground text-xs whitespace-nowrap">Standard Packaging</span>
                                )}
                              </td>

                              {/* Current Stock Input */}
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="number"
                                    min={0}
                                    value={stockDrafts[p.id] ?? String(p.stock)}
                                    onChange={(e) =>
                                      setStockDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                                    }
                                    onBlur={async () => {
                                      const raw = stockDrafts[p.id];
                                      if (raw === undefined) return;
                                      const parsed = Math.max(0, parseInt(raw, 10) || 0);
                                      setStockDrafts((prev) => {
                                        const next = { ...prev };
                                        delete next[p.id];
                                        return next;
                                      });
                                      if (parsed === p.stock) return;
                                      const toastId = toast.loading(`Saving stock for ${p.name}...`);
                                      const res = await updateStock(p.id, parsed);
                                      if (!res.success) {
                                        toast.error(res.error || "Could not save stock update to database.", { id: toastId });
                                      } else {
                                        toast.success(`Your changes are saved! ${p.name} stock set to ${parsed}.`, { id: toastId });
                                      }
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        (e.currentTarget as HTMLInputElement).blur();
                                      }
                                    }}
                                    className="w-18 px-2.5 py-1.5 rounded-xl border border-border bg-background text-ink font-semibold focus:border-gold focus:outline-none text-xs text-center"
                                  />
                                  <span className="text-muted-foreground text-[11px] font-medium">
                                    {isWatch ? "watches" : "bottles"}
                                  </span>
                                </div>
                              </td>

                              {/* Health */}
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                {isOut ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-destructive/15 text-destructive border border-destructive/30 whitespace-nowrap inline-block">
                                    Sold Out
                                  </span>
                                ) : isLow ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-600 border border-amber-500/30 whitespace-nowrap inline-block">
                                    Low ({p.stock})
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-600 border border-emerald-500/30 whitespace-nowrap inline-block">
                                    Healthy ({p.stock})
                                  </span>
                                )}
                              </td>

                              {/* Quick Restock Buttons */}
                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <div className="flex items-center justify-end gap-1">
                                  {(isWatch ? [1, 5, 10] : [5, 10, 25]).map((qty) => (
                                    <button
                                      key={qty}
                                      onClick={async () => {
                                        const nextStock = (p.stock || 0) + qty;
                                        const toastId = toast.loading(`Saving +${qty} stock for ${p.name}...`);
                                        const res = await updateStock(p.id, nextStock);
                                        if (!res.success) {
                                          toast.error(res.error || "Could not save stock to database.", { id: toastId });
                                        } else {
                                          toast.success(`Your changes are saved! Added +${qty} to ${p.name} (now ${nextStock}).`, { id: toastId });
                                        }
                                      }}
                                      className="px-2 py-1 rounded-lg border border-border/80 bg-background hover:bg-gold hover:text-ink text-[10px] font-bold transition-colors cursor-pointer"
                                    >
                                      +{qty}
                                    </button>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 5. Packaging & Presentation Boxes Management Grid */}
              {(inventoryCategoryFilter === "all" || inventoryCategoryFilter === "boxes") && (
                !isPackagingSectionVisible && inventoryCategoryFilter !== "boxes" ? (
                  <div className="p-4 rounded-2xl border border-dashed border-border/80 bg-pearl/30 flex items-center justify-between gap-3 text-xs text-muted-foreground shadow-xs">
                    <div className="flex items-center gap-2">
                      <Gift className="size-4 text-gold-deep opacity-60" />
                      <span>Luxury Presentation Boxes & Shipping Packaging tracker is hidden.</span>
                    </div>
                    <button
                      type="button"
                      onClick={togglePackagingSectionVisibility}
                      className="px-3.5 py-1.5 rounded-full border border-gold/40 text-gold-deep bg-gold/10 hover:bg-gold hover:text-ink font-bold transition-all cursor-pointer flex items-center gap-1.5 text-xs"
                    >
                      <Eye className="size-3.5" />
                      Show Packaging Section
                    </button>
                  </div>
                ) : (
                  <div className="rounded-3xl border border-border/80 bg-card overflow-hidden shadow-sm space-y-6 p-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border/60">
                      <div>
                        <div className="flex items-center gap-2">
                          <Gift className="size-5 text-gold-deep" />
                          <h3 className="font-serif text-xl font-bold text-ink">
                            Luxury Presentation Boxes & Shipping Packaging
                          </h3>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Manage stocks of gold-embossed coffrets, flacon presentation boxes, and courier transit packaging.
                        </p>
                      </div>

                      <div className="flex items-center gap-2 text-xs flex-wrap">
                        <span className="px-3 py-1 rounded-full bg-pearl border border-gold/30 font-bold text-gold-deep">
                          Total Packaging: {totalBoxes} Boxes
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowAddPackagingModal(true)}
                          className="px-3 py-1 rounded-full border border-gold/40 bg-gold/15 text-gold-deep hover:bg-gold hover:text-ink font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Plus className="size-3.5" />
                          Add Box
                        </button>
                        <button
                          type="button"
                          onClick={handleResetPackagingBoxes}
                          title="Reset to default 6 packaging boxes"
                          className="p-1.5 rounded-full border border-border bg-background text-muted-foreground hover:text-ink hover:border-gold transition-colors cursor-pointer"
                        >
                          <RotateCcw className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={togglePackagingSectionVisibility}
                          title="Hide packaging tracker from inventory view"
                          className="p-1.5 rounded-full border border-border bg-background text-muted-foreground hover:text-ink hover:border-gold transition-colors cursor-pointer"
                        >
                          <EyeOff className="size-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                      {filteredBoxes.length === 0 ? (
                        <div className="col-span-full py-10 text-center rounded-2xl border border-dashed border-border bg-pearl/20 space-y-3">
                          <Package className="size-8 mx-auto text-gold-deep opacity-60" />
                          <p className="text-sm font-serif font-bold text-ink">No packaging boxes in inventory</p>
                          <p className="text-xs text-muted-foreground max-w-md mx-auto">
                            All packaging boxes have been removed. You can create your own custom packaging boxes or restore the default ones below.
                          </p>
                          <div className="flex items-center justify-center gap-2 pt-2">
                            <button
                              type="button"
                              onClick={() => setShowAddPackagingModal(true)}
                              className="btn-gold btn-gold-hover px-4 py-2 rounded-full text-xs uppercase tracking-wider font-bold flex items-center gap-1.5 cursor-pointer"
                            >
                              <Plus className="size-3.5" />
                              Add Custom Box
                            </button>
                            <button
                              type="button"
                              onClick={handleResetPackagingBoxes}
                              className="px-4 py-2 rounded-full border border-border bg-background text-xs text-muted-foreground hover:text-ink font-semibold flex items-center gap-1.5 cursor-pointer"
                            >
                              <RotateCcw className="size-3.5" />
                              Restore Defaults
                            </button>
                          </div>
                        </div>
                      ) : (
                        filteredBoxes.map((box) => {
                          const isLowBox = box.stock <= box.minThreshold;

                          return (
                            <div
                              key={box.id}
                              className="p-5 rounded-2xl border border-border/80 bg-background flex flex-col justify-between gap-4 shadow-xs hover:border-gold/50 transition-colors"
                            >
                              <div className="space-y-2">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0 flex-1">
                                    <h4 className="font-serif text-base font-bold text-ink leading-tight truncate">
                                      {box.name}
                                    </h4>
                                    <span className="text-[10px] uppercase tracking-wider font-semibold text-gold-deep">
                                      {box.category.toUpperCase()} PACKAGING
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                        isLowBox
                                          ? "bg-amber-500/15 text-amber-600 border border-amber-500/30"
                                          : "bg-emerald-500/15 text-emerald-600 border border-emerald-500/30"
                                      }`}
                                    >
                                      {isLowBox ? "Low Supply" : "Adequate"}
                                    </span>

                                    {/* Edit Box Button */}
                                    <button
                                      type="button"
                                      onClick={() => setEditingPackagingBox(box)}
                                      title={`Edit ${box.name}`}
                                      className="p-1 rounded-lg border border-border/80 text-muted-foreground hover:text-ink hover:border-gold hover:bg-gold/10 transition-colors cursor-pointer"
                                    >
                                      <Edit3 className="size-3.5" />
                                    </button>

                                    {/* Delete / Remove Box Button */}
                                    <button
                                      type="button"
                                      onClick={() => handleDeletePackagingBox(box.id, box.name)}
                                      title={`Remove ${box.name}`}
                                      className="p-1 rounded-lg border border-border/80 text-muted-foreground hover:text-destructive hover:border-destructive/40 hover:bg-destructive/10 transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="size-3.5" />
                                    </button>
                                  </div>
                                </div>

                                <p className="text-xs text-ink font-medium">
                                  Suitable For: <strong className="text-muted-foreground font-normal">{box.suitableFor}</strong>
                                </p>
                                <p className="text-[11px] text-muted-foreground leading-relaxed line-clamp-2">
                                  {box.material}
                                </p>
                              </div>

                              <div className="pt-3 border-t border-border/40 flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <input
                                    type="number"
                                    min={0}
                                    value={box.stock}
                                    onChange={(e) => updatePackagingStock(box.id, parseInt(e.target.value) || 0, true)}
                                    className="w-20 px-3 py-1 rounded-lg border border-border bg-card text-ink font-bold text-xs focus:border-gold focus:outline-none"
                                  />
                                  <span className="text-xs text-muted-foreground font-medium">boxes</span>
                                </div>

                                <div className="flex items-center gap-1">
                                  {[25, 50, 100].map((qty) => (
                                    <button
                                      key={qty}
                                      onClick={() => {
                                        updatePackagingStock(box.id, qty);
                                        toast.success(`Restocked +${qty} boxes of ${box.name}`);
                                      }}
                                      className="px-2 py-1 rounded-md border border-border/80 text-[10px] font-bold hover:bg-gold hover:text-ink transition-colors cursor-pointer"
                                    >
                                      +{qty}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )
              )}

              {/* 6. Specific Fragrance Liquid Milliliters (ml) Reserve Table */}
              <div className="rounded-3xl border border-border/80 bg-card overflow-hidden shadow-sm p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border/60">
                  <div className="flex items-center gap-2">
                    <Droplets className="size-5 text-sky-600" />
                    <div>
                      <h3 className="font-serif text-lg text-ink font-bold">
                        Fragrance Liquid Juice Reserves (ml) Matrix
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        Specific breakdown of pure liquid extrait and concentrated attar volume currently resting in the vault.
                      </p>
                    </div>
                  </div>

                  <span className="text-xs font-mono font-bold text-ink bg-pearl px-3 py-1 rounded-full border border-gold/30">
                    Grand Total: {totalLiquidMl.toLocaleString()} ml
                  </span>
                </div>

                <div className="w-full overflow-hidden">
                  <table className="w-full text-left text-xs table-auto">
                    <thead>
                      <tr className="border-b border-border bg-muted/30 uppercase tracking-wider text-[10px] text-muted-foreground">
                        <th className="py-2.5 px-4 w-[32%]">Fragrance</th>
                        <th className="py-2.5 px-4 w-[12%]">Type</th>
                        <th className="py-2.5 px-4 w-[10%]">Flacon Size</th>
                        <th className="py-2.5 px-4 w-[14%]">Bottles in Stock</th>
                        <th className="py-2.5 px-4 w-[14%] font-bold text-sky-700">Liquid Juice in ml</th>
                        <th className="py-2.5 px-4 w-[12%]">Retail Value</th>
                        <th className="py-2.5 px-4 w-[6%] text-right">Vault Share</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {fragranceProducts
                        .map((p) => {
                          const ml = extractVolumeInMl(p.volume);
                          const totalMl = (p.stock || 0) * ml;
                          const retailVal = (p.stock || 0) * p.price;
                          const share = totalLiquidMl > 0 ? Math.round((totalMl / totalLiquidMl) * 100) : 0;

                          return { p, ml, totalMl, retailVal, share };
                        })
                        .sort((a, b) => b.totalMl - a.totalMl)
                        .map(({ p, ml, totalMl, retailVal, share }) => (
                          <tr key={p.id} className="hover:bg-muted/20 transition-colors">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2.5">
                                <img
                                  src={p.image}
                                  alt={p.name}
                                  className="size-8 rounded-lg object-contain bg-pearl border border-border shrink-0"
                                />
                                <span className="font-serif font-bold text-ink whitespace-nowrap">{p.name}</span>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-muted-foreground whitespace-nowrap">{p.category}</td>
                            <td className="py-3 px-4 font-semibold text-ink whitespace-nowrap">{ml} ml</td>
                            <td className="py-3 px-4 font-mono font-semibold text-ink whitespace-nowrap">{p.stock} bottles</td>
                            <td className="py-3 px-4 font-bold text-sky-700 font-mono text-sm whitespace-nowrap">
                              {totalMl.toLocaleString()} ml
                            </td>
                            <td className="py-3 px-4 font-serif font-semibold text-ink whitespace-nowrap">
                              {formatPKR(retailVal)}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="flex items-center justify-end gap-2">
                                <span className="font-mono text-xs text-muted-foreground">{share}%</span>
                                <div className="w-16 h-1.5 rounded-full bg-muted overflow-hidden">
                                  <div className="h-full bg-sky-500 rounded-full" style={{ width: `${share}%` }} />
                                </div>
                              </div>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          );
        })()}

        {/* TAB 2: Products & Dynamic Pricing */}
        {activeTab === "products" && (
          <div className="rounded-3xl border border-border/80 bg-card overflow-hidden shadow-sm">
            <div className="p-6 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-serif text-2xl text-ink">Products & Dynamic Pricing</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Set prices in PKR, toggle featured showcases, edit sensory specifications, and batch upload items.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadCsvTemplate}
                  className="px-3.5 py-2 rounded-full border border-border/80 bg-pearl/60 text-ink font-semibold text-xs flex items-center gap-1.5 hover:bg-gold/20 cursor-pointer"
                  title="Download blank CSV template for Excel or Google Sheets"
                >
                  <FileSpreadsheet className="size-3.5 text-gold-deep" />
                  <span>CSV Template</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowBulkModal(true)}
                  className="px-3.5 py-2 rounded-full border border-gold/40 bg-pearl text-gold-deep font-semibold text-xs flex items-center gap-1.5 hover:bg-gold hover:text-ink cursor-pointer"
                >
                  <UploadCloud className="size-3.5" />
                  <span>Bulk Upload</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowAddModal(true)}
                  className="btn-gold btn-gold-hover px-4 py-2 rounded-full text-xs uppercase tracking-wider font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Plus className="size-4" />
                  Add Fragrance
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/40 uppercase tracking-wider text-[10px] text-muted-foreground">
                    <th className="py-3 px-6">Product</th>
                    <th className="py-3 px-6">Category</th>
                    <th className="py-3 px-6">Bottle Volume</th>
                    <th className="py-3 px-6">Price (PKR)</th>
                    <th className="py-3 px-6">Homepage Showcase</th>
                    <th className="py-3 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {products.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-14 text-center text-muted-foreground">
                        <Package className="size-8 mx-auto text-gold-deep opacity-60 mb-2" />
                        <p className="font-serif text-base text-ink">No fragrances found in catalog</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          Your Supabase catalog is currently empty. Use the "Add New Fragrance" button or upload a CSV template to add items.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    products.map((p) => (
                    <tr key={p.id} className="hover:bg-muted/20 transition-colors">
                      <td className="py-4 px-6 flex items-center gap-3">
                        <img src={p.image} alt={p.name} className="size-11 rounded-lg object-contain bg-pearl border border-border" />
                        <div>
                          <p className="font-serif text-sm font-semibold text-ink">{p.name}</p>
                          <p className="text-[10px] text-gold-deep font-semibold">{p.volume}</p>
                        </div>
                      </td>
                      <td className="py-4 px-6 text-muted-foreground">{p.category}</td>
                      {/* BOTTLE VOLUME EDITING */}
                      <td className="py-4 px-6">
                        {editingVolumeId === p.id ? (
                          <div className="flex flex-col gap-1.5 min-w-[200px]">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={tempVolume}
                                onChange={(e) => setTempVolume(e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-gold bg-background text-ink font-semibold text-xs focus:outline-none"
                                placeholder="e.g. 12ml Pure Attar"
                                autoFocus
                              />
                              <button
                                onClick={() => {
                                  if (tempVolume.trim()) {
                                    updateProduct(p.id, { volume: tempVolume.trim() });
                                    setEditingVolumeId(null);
                                    toast.success(`Updated ${p.name} volume to "${tempVolume.trim()}"`);
                                  }
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-gold text-ink font-bold text-[11px] hover:brightness-105"
                              >
                                Save
                              </button>
                              <button
                                onClick={() => setEditingVolumeId(null)}
                                className="px-2 py-1.5 text-muted-foreground hover:text-ink text-[11px]"
                              >
                                Cancel
                              </button>
                            </div>
                            {/* Preset Pills */}
                            <div className="flex flex-wrap gap-1">
                              {["6ml Pure Attar", "12ml Pure Attar", "50ml Extrait", "100ml Extrait"].map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => setTempVolume(preset)}
                                  className="text-[9px] px-2 py-0.5 rounded-full border border-border/80 hover:border-gold hover:text-gold-deep bg-pearl transition-colors"
                                >
                                  {preset}
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-pearl border border-gold/30 text-ink">
                              {p.volume}
                            </span>
                            <button
                              onClick={() => {
                                setEditingVolumeId(p.id);
                                setTempVolume(p.volume);
                              }}
                              className="p-1 text-muted-foreground hover:text-gold-deep rounded transition-colors"
                              title="Edit Bottle Volume"
                            >
                              <Edit3 className="size-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-6">
                        {editingPriceId === p.id ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              value={tempPrice}
                              onChange={(e) => setTempPrice(Number(e.target.value))}
                              className="w-28 px-3 py-1.5 rounded-lg border border-gold bg-background text-ink font-semibold focus:outline-none"
                            />
                            <button
                              onClick={() => {
                                updateProduct(p.id, { price: tempPrice });
                                setEditingPriceId(null);
                                toast.success("Price updated!");
                              }}
                              className="px-3 py-1.5 rounded-lg bg-gold text-ink font-semibold text-[11px]"
                            >
                              Save
                            </button>
                            <button
                              onClick={() => setEditingPriceId(null)}
                              className="px-2 py-1.5 text-muted-foreground hover:text-ink text-[11px]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="font-serif text-base font-semibold text-ink">
                              {formatPKR(p.price)}
                            </span>
                            <button
                              onClick={() => {
                                setEditingPriceId(p.id);
                                setTempPrice(p.price);
                              }}
                              className="p-1 text-muted-foreground hover:text-gold-deep"
                              title="Edit Price"
                            >
                              <Edit3 className="size-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-6">
                        <button
                          onClick={() => {
                            updateProduct(p.id, { isFeatured: !p.isFeatured });
                            toast.success(`Updated ${p.name} featured status.`);
                          }}
                          className={`px-3 py-1 rounded-full text-[10px] font-semibold border ${
                            p.isFeatured
                              ? "bg-gold/20 text-ink border-gold/40"
                              : "bg-muted text-muted-foreground border-border"
                          }`}
                        >
                          {p.isFeatured ? "Featured on Home" : "Catalog Only"}
                        </button>
                      </td>
                      <td className="py-4 px-6 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => setEditingProduct({ 
                              ...p, 
                              images: (p.images && p.images.length > 0) ? [...p.images] : [p.image || "/product-box.jpg"],
                              availableSizes: p.availableSizes || (settings.flaconSizes ? settings.flaconSizes.filter(s => s.isEnabled).map(s => s.label) : ["3ml", "6ml", "12ml", "50ml"]),
                            })}
                            className="p-2 rounded-lg border border-gold/60 text-gold-deep hover:bg-gold hover:text-ink transition-colors"
                            title="Edit Full Fragrance & Volume Details"
                          >
                            <Edit3 className="size-3.5" />
                          </button>
                          <Link
                            to="/product/$id"
                            params={{ id: p.id }}
                            className="p-2 rounded-lg border border-border text-muted-foreground hover:text-ink hover:bg-pearl"
                            title="View on Store"
                          >
                            <Eye className="size-3.5" />
                          </Link>
                          <button
                            onClick={() => handleDuplicateProduct(p)}
                            className="p-2 rounded-lg border border-border text-muted-foreground hover:text-gold-deep hover:bg-gold/10 transition-colors"
                            title="Duplicate Fragrance (Create New Edition)"
                          >
                            <Copy className="size-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              requestConfirm({
                                title: `Delete Fragrance: ${p.name}`,
                                message: `Are you sure you want to delete "${p.name}"? This will permanently remove the item from your store catalog and database.`,
                                confirmText: "Delete Fragrance",
                                cancelText: "Keep Fragrance",
                                isDestructive: true,
                                icon: "trash",
                                onConfirm: async () => {
                                  const toastId = toast.loading(`Deleting ${p.name}...`);
                                  const res = await deleteProduct(p.id);
                                  if (res.success) {
                                    toast.success(`Deleted ${p.name}`, { id: toastId });
                                    refreshDataFromServer();
                                  } else {
                                    toast.error(res.error || `Failed to delete ${p.name}`, { id: toastId });
                                  }
                                },
                              });
                            }}
                            className="p-2 rounded-lg border border-border text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer transition-colors"
                            title="Delete Item"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB: SHIPPING RATES & COURIER MATRIX */}
        {activeTab === "shipping" && (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-serif text-2xl text-ink font-bold flex items-center gap-2">
                  <Truck className="size-6 text-gold-deep" />
                  Shipping Rates & Delivery Matrix
                </h2>
                <p className="text-xs text-muted-foreground mt-1">
                  Configure nationwide courier fees, automated free delivery thresholds, express flight dispatch, and local city rates.
                </p>
              </div>

              <button
                type="button"
                disabled={isSavingSettings}
                onClick={handleSaveSettings}
                className="btn-gold btn-gold-hover px-6 py-2.5 rounded-full text-xs uppercase tracking-widest font-bold flex items-center gap-2 shadow-md shrink-0 cursor-pointer self-start sm:self-auto disabled:opacity-50"
              >
                <Check className="size-4" />
                <span>{isSavingSettings ? "Saving to Database..." : "Save Shipping Rates to Database"}</span>
              </button>
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                
                {/* Left Column: Courier Rates Configuration */}
                <div className="lg:col-span-8 space-y-6">
                  
                  {/* Card 1: Standard Nationwide Courier */}
                  <div className="p-6 rounded-3xl border border-border/80 bg-card shadow-sm space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-border/60">
                      <div className="flex items-center gap-2.5">
                        <div className="size-9 rounded-full bg-gold/15 border border-gold/40 grid place-items-center">
                          <Truck className="size-4 text-gold-deep" />
                        </div>
                        <div>
                          <h3 className="font-serif text-lg text-ink font-bold">Standard Nationwide Delivery</h3>
                          <p className="text-[11px] text-muted-foreground">Applies to all cities across Pakistan (Karachi, Islamabad, Peshawar, Quetta, etc.)</p>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-pearl border border-gold/40 text-ink">
                        Default Rate
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                          Courier Fee (PKR) *
                        </label>
                        <div className="relative">
                          <span className="absolute left-3 top-2.5 text-xs text-muted-foreground font-serif">₨</span>
                          <input
                            type="number"
                            required
                            min={0}
                            value={settingsForm.standardShippingFee}
                            onChange={(e) => setSettingsForm({ ...settingsForm, standardShippingFee: Number(e.target.value) })}
                            className="w-full pl-8 pr-4 py-2 rounded-xl border border-border bg-background text-sm font-semibold text-ink focus:border-gold focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                          Delivery Timeline
                        </label>
                        <input
                          type="text"
                          value={settingsForm.shippingEstimateDays || "2-4 Business Days"}
                          onChange={(e) => setSettingsForm({ ...settingsForm, shippingEstimateDays: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none"
                          placeholder="e.g. 2-4 Business Days"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                          Courier Services
                        </label>
                        <input
                          type="text"
                          value={settingsForm.courierPartners || "TCS Express & Leopards"}
                          onChange={(e) => setSettingsForm({ ...settingsForm, courierPartners: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none"
                          placeholder="e.g. TCS & Leopards Courier"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Card 2: Automated Free Shipping Promotion Threshold */}
                  <div className="p-6 rounded-3xl border border-gold/40 bg-pearl/40 shadow-sm space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-gold/20">
                      <div className="flex items-center gap-2.5">
                        <div className="size-9 rounded-full bg-emerald-500/15 border border-emerald-500/40 grid place-items-center text-emerald-600">
                          <CheckCircle2 className="size-4" />
                        </div>
                        <div>
                          <h3 className="font-serif text-lg text-ink font-bold">Automated Free Shipping Incentive</h3>
                          <p className="text-[11px] text-muted-foreground">Waive shipping fees automatically when cart subtotal meets your threshold.</p>
                        </div>
                      </div>

                      <label className="flex items-center gap-2 cursor-pointer">
                        <span className="text-xs font-semibold text-ink">Enable</span>
                        <input
                          type="checkbox"
                          checked={settingsForm.freeShippingEnabled !== false}
                          onChange={(e) => setSettingsForm({ ...settingsForm, freeShippingEnabled: e.target.checked })}
                          className="size-4 accent-gold cursor-pointer"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                      <div>
                        <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                          Free Shipping Minimum Cart Value (PKR) *
                        </label>
                        <div className="relative">
                          <span className="absolute left-3 top-2.5 text-xs text-muted-foreground font-serif">₨</span>
                          <input
                            type="number"
                            required
                            min={500}
                            step={500}
                            value={settingsForm.freeShippingThreshold}
                            onChange={(e) => setSettingsForm({ ...settingsForm, freeShippingThreshold: Number(e.target.value) })}
                            className="w-full pl-8 pr-4 py-2 rounded-xl border border-gold bg-background text-sm font-serif font-bold text-ink focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="p-3 rounded-2xl bg-card border border-border/80 text-xs text-muted-foreground space-y-1">
                        <p className="font-semibold text-ink">💡 Active Live Promotion:</p>
                        <p>
                          Orders of <strong className="text-gold-deep">{formatPKR(settingsForm.freeShippingThreshold)}</strong> or more will automatically receive <strong className="text-emerald-600">₨ 0 (FREE)</strong> delivery at checkout.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Card 3: Cash on Delivery Handling Fee */}
                  <div className="p-5 rounded-3xl border border-border/80 bg-card space-y-3">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <h4 className="font-serif text-base text-ink font-bold">Cash on Delivery (COD) Handling Surcharge</h4>
                        <p className="text-[11px] text-muted-foreground">Additional courier fee charged when paying cash at doorstep (Enter 0 for Free COD)</p>
                      </div>
                      <div className="w-36 shrink-0">
                        <div className="relative">
                          <span className="absolute left-3 top-2 text-xs text-muted-foreground font-serif">₨</span>
                          <input
                            type="number"
                            min={0}
                            value={settingsForm.codFee || 0}
                            onChange={(e) => setSettingsForm({ ...settingsForm, codFee: Number(e.target.value) })}
                            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-border bg-background text-xs font-semibold text-ink focus:border-gold focus:outline-none"
                            placeholder="0"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                </div>

                {/* Right Column: Live Customer Experience Simulation */}
                <div className="lg:col-span-4 space-y-6">
                  <div className="p-6 rounded-3xl border border-gold/50 bg-card shadow-md space-y-5 sticky top-24">
                    <div className="flex items-center gap-2 pb-3 border-b border-border">
                      <Truck className="size-4 text-gold-deep" />
                      <h3 className="font-serif text-lg text-ink font-bold">Live Checkout Preview</h3>
                    </div>

                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Your store uses <strong>1 unified delivery method</strong> (Standard Courier Delivery):
                    </p>

                    <div className="space-y-3 text-xs">
                      <div className="p-3.5 rounded-2xl bg-pearl border border-gold/40 flex items-center justify-between">
                        <div>
                          <p className="font-semibold text-ink">Standard Courier (&lt; {formatPKR(settingsForm.freeShippingThreshold)})</p>
                          <p className="text-[10px] text-muted-foreground">{settingsForm.shippingEstimateDays || "2-4 Business Days"}</p>
                        </div>
                        <span className="font-serif font-bold text-ink">{formatPKR(settingsForm.standardShippingFee)}</span>
                      </div>

                      {settingsForm.freeShippingEnabled !== false && (
                        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between">
                          <div>
                            <p className="font-semibold text-emerald-800">Free Delivery (&ge; {formatPKR(settingsForm.freeShippingThreshold)})</p>
                            <p className="text-[10px] text-emerald-600">Automatic Nationwide Waiver</p>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white">FREE (₨ 0)</span>
                        </div>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={isSavingSettings}
                      className="w-full btn-gold btn-gold-hover py-3 rounded-full text-xs uppercase tracking-widest font-bold flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
                    >
                      <Check className="size-4" />
                      <span>{isSavingSettings ? "Saving to Database..." : "Save Shipping Rates to Database"}</span>
                    </button>
                  </div>
                </div>

              </div>
            </form>
          </div>
        )}

        {/* TAB 3: SMART DISCOUNT & PROMO GENERATOR */}
        {activeTab === "coupons" && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              
              {/* Left Form: Create New Discount Code */}
              <div className="lg:col-span-5 rounded-3xl border border-gold/40 bg-card p-6 sm:p-7 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-border">
                  <div className="flex items-center gap-2">
                    <Percent className="size-5 text-gold-deep" />
                    <h3 className="font-serif text-xl text-ink font-bold">Generate Promo Code</h3>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateVIPBatch}
                    className="text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-full bg-pearl border border-gold/40 text-gold-deep hover:bg-gold hover:text-ink font-bold transition-colors"
                    title="Generate 5 single-use random VIP coupons"
                  >
                    + Batch VIP Codes
                  </button>
                </div>

                <form onSubmit={handleCreateCoupon} className="space-y-4">
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Coupon Code *
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        required
                        placeholder="e.g. RAMADAN20 or FLASH500"
                        value={newCoupon.code}
                        onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value.toUpperCase() })}
                        className="flex-1 px-4 py-2.5 rounded-xl border border-border bg-background text-sm font-mono font-bold text-ink focus:border-gold focus:outline-none uppercase"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const prefixes = ["LUXE", "EID", "VIP", "SAVE", "MAISON"];
                          const rnd = `${prefixes[Math.floor(Math.random() * prefixes.length)]}${Math.floor(10 + Math.random() * 90)}`;
                          setNewCoupon({ ...newCoupon, code: rnd });
                        }}
                        className="px-3 py-2 rounded-xl border border-border bg-pearl hover:bg-gold hover:text-ink text-xs font-semibold text-muted-foreground transition-colors cursor-pointer shrink-0"
                        title="Generate random code name"
                      >
                        Random
                      </button>
                    </div>
                  </div>

                  {/* PROMINENT OFFER FORMAT OPTION: IN PERCENT OR IN NUMBER */}
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] uppercase tracking-wider text-ink font-bold">
                        Do you want to give offer in percent or in number? *
                      </label>
                      <span className="text-[10px] text-gold-deep font-semibold">
                        Choose Format
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {/* 1: Percent */}
                      <button
                        type="button"
                        onClick={() => {
                          setNewCoupon({
                            ...newCoupon,
                            type: "percent",
                            value: newCoupon.type === "percent" ? newCoupon.value : 15,
                          });
                        }}
                        className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                          newCoupon.type === "percent"
                            ? "bg-gold/15 border-gold shadow-xs ring-1 ring-gold text-ink"
                            : "bg-background border-border/80 hover:border-gold/50 text-muted-foreground"
                        }`}
                      >
                        <div className="flex items-center justify-between w-full mb-1">
                          <span className="font-serif font-bold text-xs sm:text-sm text-ink flex items-center gap-1.5">
                            <Percent className="size-3.5 text-gold-deep" />
                            In Percent (%)
                          </span>
                          {newCoupon.type === "percent" && (
                            <span className="size-2 rounded-full bg-gold-deep shrink-0" />
                          )}
                        </div>
                        <p className="text-[10px] leading-tight text-muted-foreground">
                          e.g. 15% OFF total cart
                        </p>
                      </button>

                      {/* 2: In Number */}
                      <button
                        type="button"
                        onClick={() => {
                          setNewCoupon({
                            ...newCoupon,
                            type: "flat",
                            value: newCoupon.type === "flat" ? newCoupon.value : 500,
                          });
                        }}
                        className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                          newCoupon.type === "flat"
                            ? "bg-emerald-500/15 border-emerald-500 shadow-xs ring-1 ring-emerald-500 text-ink"
                            : "bg-background border-border/80 hover:border-emerald-500/50 text-muted-foreground"
                        }`}
                      >
                        <div className="flex items-center justify-between w-full mb-1">
                          <span className="font-serif font-bold text-xs sm:text-sm text-ink flex items-center gap-1.5">
                            <Banknote className="size-3.5 text-emerald-600" />
                            In Number (₨)
                          </span>
                          {newCoupon.type === "flat" && (
                            <span className="size-2 rounded-full bg-emerald-600 shrink-0" />
                          )}
                        </div>
                        <p className="text-[10px] leading-tight text-muted-foreground">
                          e.g. Flat ₨ 500 OFF order
                        </p>
                      </button>

                      {/* 3: Free Delivery */}
                      <button
                        type="button"
                        onClick={() => {
                          setNewCoupon({
                            ...newCoupon,
                            type: "shipping",
                            value: 0,
                          });
                        }}
                        className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                          newCoupon.type === "shipping"
                            ? "bg-blue-500/15 border-blue-500 shadow-xs ring-1 ring-blue-500 text-ink"
                            : "bg-background border-border/80 hover:border-blue-500/50 text-muted-foreground"
                        }`}
                      >
                        <div className="flex items-center justify-between w-full mb-1">
                          <span className="font-serif font-bold text-xs sm:text-sm text-ink flex items-center gap-1.5">
                            <Truck className="size-3.5 text-blue-600" />
                            Free Delivery
                          </span>
                          {newCoupon.type === "shipping" && (
                            <span className="size-2 rounded-full bg-blue-600 shrink-0" />
                          )}
                        </div>
                        <p className="text-[10px] leading-tight text-muted-foreground">
                          ₨ 0 shipping charges
                        </p>
                      </button>
                    </div>
                  </div>

                  {/* DYNAMIC VALUE FIELD */}
                  {newCoupon.type === "percent" && (
                    <div className="p-3.5 rounded-2xl bg-amber-500/5 border border-amber-500/20 space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="block text-[11px] uppercase tracking-wider text-ink font-bold">
                          Discount Percentage (% OFF) *
                        </label>
                        <span className="text-[10px] text-amber-700 dark:text-gold font-semibold">
                          Deducts {newCoupon.value || 0}% from order subtotal
                        </span>
                      </div>
                      <div className="relative">
                        <input
                          type="number"
                          min={1}
                          max={100}
                          required
                          placeholder="e.g. 15"
                          value={newCoupon.value || ""}
                          onChange={(e) => setNewCoupon({ ...newCoupon, value: Number(e.target.value) })}
                          className="w-full pl-4 pr-10 py-2.5 rounded-xl border border-border bg-background text-sm text-ink font-bold focus:border-gold focus:outline-none"
                        />
                        <div className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-amber-700 dark:text-gold pointer-events-none">
                          %
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 pt-1 flex-wrap">
                        <span className="text-[10px] text-muted-foreground font-medium">Quick percent presets:</span>
                        {[10, 15, 20, 25, 30, 50].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => setNewCoupon({ ...newCoupon, value: pct })}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
                              newCoupon.value === pct
                                ? "bg-amber-600 text-white border-amber-600"
                                : "bg-card border-border hover:border-gold text-muted-foreground hover:text-ink"
                            }`}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {newCoupon.type === "flat" && (
                    <div className="p-3.5 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="block text-[11px] uppercase tracking-wider text-ink font-bold">
                          Discount Amount in Number / PKR (₨) *
                        </label>
                        <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold">
                          Deducts flat ₨ {(newCoupon.value || 0).toLocaleString()} directly from total
                        </span>
                      </div>
                      <div className="relative">
                        <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-emerald-700 pointer-events-none font-serif">
                          ₨
                        </div>
                        <input
                          type="number"
                          min={1}
                          required
                          placeholder="e.g. 500"
                          value={newCoupon.value || ""}
                          onChange={(e) => setNewCoupon({ ...newCoupon, value: Number(e.target.value) })}
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink font-mono font-bold focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                      <div className="flex items-center gap-1.5 pt-1 flex-wrap">
                        <span className="text-[10px] text-muted-foreground font-medium">Quick rupee presets:</span>
                        {[250, 500, 1000, 1500, 2000].map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setNewCoupon({ ...newCoupon, value: val })}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
                              newCoupon.value === val
                                ? "bg-emerald-600 text-white border-emerald-600"
                                : "bg-card border-border hover:border-emerald-500 text-muted-foreground hover:text-ink"
                            }`}
                          >
                            ₨ {val.toLocaleString()}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {newCoupon.type === "shipping" && (
                    <div className="p-3.5 rounded-2xl bg-blue-500/10 border border-blue-500/30 flex items-center gap-3">
                      <div className="size-9 rounded-xl bg-blue-500/15 border border-blue-500/30 grid place-items-center shrink-0">
                        <Truck className="size-4 text-blue-600" />
                      </div>
                      <div className="text-xs">
                        <p className="font-bold text-ink">Free Nationwide Shipping Voucher</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Standard and express shipping fees will be automatically waived (₨ 0 delivery).
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                        Min. Order (PKR)
                      </label>
                      <input
                        type="number"
                        min={0}
                        placeholder="0 for none"
                        value={newCoupon.minOrder}
                        onChange={(e) => setNewCoupon({ ...newCoupon, minOrder: Number(e.target.value) })}
                        className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                        Max Redemptions
                      </label>
                      <input
                        type="number"
                        min={1}
                        placeholder="100"
                        value={newCoupon.maxUses}
                        onChange={(e) => setNewCoupon({ ...newCoupon, maxUses: Number(e.target.value) })}
                        className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Campaign Description / Tagline
                    </label>
                    <input
                      type="text"
                      placeholder={newCoupon.type === "percent" ? `Special ${newCoupon.value}% OFF Voucher` : newCoupon.type === "flat" ? `Flat ₨ ${newCoupon.value} OFF Privilege Voucher` : "Complimentary Shipping"}
                      value={newCoupon.description}
                      onChange={(e) => setNewCoupon({ ...newCoupon, description: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    />
                  </div>

                  {/* Real-time Visual Preview */}
                  <div className="p-3 rounded-2xl bg-pearl/70 border border-gold/30 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold flex items-center gap-1">
                        <Sparkles className="size-3 text-gold-deep" /> Live Checkout Preview
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        newCoupon.type === "percent"
                          ? "bg-amber-500/15 text-amber-800 dark:text-gold border border-amber-500/30"
                          : newCoupon.type === "flat"
                          ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-400 border border-emerald-500/30"
                          : "bg-blue-500/15 text-blue-800 dark:text-blue-400 border border-blue-500/30"
                      }`}>
                        {newCoupon.type === "percent" ? "● Offer in Percent" : newCoupon.type === "flat" ? "● Offer in Number" : "● Free Delivery"}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="font-mono font-bold text-xs text-ink bg-card px-2 py-0.5 rounded border border-border">
                        {newCoupon.code.trim() ? newCoupon.code.toUpperCase() : "PROMO-CODE"}
                      </span>
                      <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        {newCoupon.type === "percent"
                          ? `→ ${newCoupon.value || 0}% OFF Order Subtotal`
                          : newCoupon.type === "flat"
                          ? `→ Flat ₨ ${(newCoupon.value || 0).toLocaleString()} OFF Order Total`
                          : "→ 100% Free Shipping (₨ 0 Delivery)"}
                      </span>
                    </div>
                    <p className="text-[10px] text-muted-foreground">
                      {newCoupon.minOrder > 0 ? `Requires min spend of ₨ ${newCoupon.minOrder.toLocaleString()}.` : "No minimum order limit."}{" "}
                      {newCoupon.maxUses ? `Usable up to ${newCoupon.maxUses} times.` : "Unlimited redemptions."}
                    </p>
                  </div>

                  <button
                    type="submit"
                    className="w-full btn-gold btn-gold-hover py-3.5 rounded-full text-xs uppercase tracking-widest font-bold flex items-center justify-center gap-2 shadow-lg cursor-pointer"
                  >
                    <Plus className="size-4" />
                    Activate Coupon Code
                  </button>
                </form>
              </div>

              {/* Right Table: Active Discounts & Usage Tracker */}
              <div className="lg:col-span-7 rounded-3xl border border-border/80 bg-card overflow-hidden shadow-sm">
                <div className="p-6 border-b border-border flex justify-between items-center">
                  <div>
                    <h3 className="font-serif text-xl text-ink font-bold">Active Promo Codes ({coupons.length})</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Coupons work immediately on the checkout page. You can edit percent/number offers anytime.
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border bg-muted/40 uppercase tracking-wider text-[10px] text-muted-foreground">
                        <th className="py-3 px-5">Code</th>
                        <th className="py-3 px-5">Discount Offer</th>
                        <th className="py-3 px-5">Min Spend</th>
                        <th className="py-3 px-5">Redeemed</th>
                        <th className="py-3 px-5">Status</th>
                        <th className="py-3 px-5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {coupons.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-12 text-center text-muted-foreground">
                            <Tag className="size-8 mx-auto text-gold-deep opacity-60 mb-2" />
                            <p className="font-serif text-sm font-semibold text-ink">No promotional vouchers created yet</p>
                            <p className="text-xs text-muted-foreground mt-1">Use the form on the left to activate launch coupons and discount codes.</p>
                          </td>
                        </tr>
                      ) : (
                        coupons.map((c) => (
                        <tr key={c.id} className="hover:bg-muted/20 transition-colors">
                          <td className="py-4 px-5">
                            <span className="font-mono font-bold text-sm text-ink px-2 py-1 rounded bg-pearl border border-gold/40">
                              {c.code}
                            </span>
                            <p className="text-[10px] text-muted-foreground mt-1 truncate max-w-[140px]">{c.description}</p>
                          </td>
                          <td className="py-4 px-5">
                            {c.type === "percent" ? (
                              <div className="flex flex-col items-start gap-0.5">
                                <span className="inline-flex items-center gap-1 font-bold text-xs text-amber-700 dark:text-gold bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded-md">
                                  <Percent className="size-3" />
                                  {c.value}% OFF
                                </span>
                                <span className="text-[10px] text-muted-foreground font-medium">In Percent</span>
                              </div>
                            ) : c.type === "flat" ? (
                              <div className="flex flex-col items-start gap-0.5">
                                <span className="inline-flex items-center gap-1 font-bold text-xs text-emerald-700 dark:text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-md font-mono">
                                  <Banknote className="size-3" />
                                  {formatPKR(c.value)} OFF
                                </span>
                                <span className="text-[10px] text-muted-foreground font-medium">In Number (₨ Flat)</span>
                              </div>
                            ) : (
                              <div className="flex flex-col items-start gap-0.5">
                                <span className="inline-flex items-center gap-1 font-bold text-xs text-blue-700 dark:text-blue-400 bg-blue-500/15 border border-blue-500/30 px-2 py-0.5 rounded-md">
                                  <Truck className="size-3" />
                                  Free Delivery
                                </span>
                                <span className="text-[10px] text-muted-foreground font-medium">₨ 0 Shipping</span>
                              </div>
                            )}
                          </td>
                          <td className="py-4 px-5 text-muted-foreground">
                            {c.minOrder > 0 ? formatPKR(c.minOrder) : "No min"}
                          </td>
                          <td className="py-4 px-5 font-mono">
                            {c.usedCount} {c.maxUses ? `/ ${c.maxUses}` : "uses"}
                          </td>
                          <td className="py-4 px-5">
                            <button
                              onClick={async () => {
                                const toastId = toast.loading(`Saving coupon ${c.code}...`);
                                const res = await toggleCoupon(c.id);
                                if (!res.success) {
                                  toast.error(res.error || "Could not update coupon in database.", { id: toastId });
                                } else {
                                  toast.success(`Your changes are saved! Coupon ${c.code} status updated.`, { id: toastId });
                                }
                              }}
                              className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors cursor-pointer ${
                                c.isActive
                                  ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30"
                                  : "bg-muted text-muted-foreground border-border"
                              }`}
                            >
                              {c.isActive ? "Active" : "Disabled"}
                            </button>
                          </td>
                          <td className="py-4 px-5 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => setEditingCoupon({ ...c })}
                                className="text-muted-foreground hover:text-gold-deep p-1.5 rounded-lg hover:bg-muted transition-colors cursor-pointer"
                                title="Edit Coupon (Change Percent/Number, Value, Limits)"
                              >
                                <Edit3 className="size-4" />
                              </button>
                              <button
                                onClick={async () => {
                                  const toastId = toast.loading(`Deleting coupon ${c.code}...`);
                                  const res = await deleteCoupon(c.id);
                                  if (!res.success) {
                                    toast.error(res.error || "Could not delete coupon from database.", { id: toastId });
                                  } else {
                                    toast.success(`Your changes are saved! Deleted coupon ${c.code}.`, { id: toastId });
                                  }
                                }}
                                className="text-muted-foreground hover:text-destructive p-1.5 rounded-lg hover:bg-destructive/10 transition-colors cursor-pointer"
                                title="Delete Coupon"
                              >
                                <Trash2 className="size-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )))}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* TAB 3: ORDERS & COURIER DISPATCH */}
        {activeTab === "orders" && (
          <div className="space-y-6">
            <div className="rounded-3xl border border-border/80 bg-card overflow-hidden shadow-sm">
              <div className="p-6 border-b border-border flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
                <div>
                  <h2 className="font-serif text-2xl text-ink font-bold">Customer Orders & Dispatch Ledger</h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Assign Pakistani couriers (TCS / Leopards / Trax) and send tracking numbers to customers via WhatsApp.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (filteredOrders.length === 0) {
                        toast.error("No orders available to print.");
                        return;
                      }
                      printDeliveryLabel(filteredOrders);
                    }}
                    className="btn-gold btn-gold-hover px-4 py-2 rounded-full text-xs uppercase tracking-wider font-bold flex items-center gap-1.5 shrink-0 shadow-xs cursor-pointer"
                    title="Print courier delivery parcel slips with customer details for all filtered orders"
                  >
                    <Printer className="size-3.5" />
                    Print Delivery Slips ({filteredOrders.length})
                  </button>
                  <button
                    onClick={handleExportCourierCSV}
                    className="px-4 py-2 rounded-full border border-gold/60 bg-gold/15 text-xs uppercase tracking-wider text-ink font-bold flex items-center gap-1.5 hover:bg-gold transition-colors shrink-0 shadow-xs"
                    title="Export in bulk booking format for TCS Connect and Leopards CMS"
                  >
                    <Truck className="size-3.5 text-gold-deep" />
                    TCS / Leopards Booking (CSV)
                  </button>
                  <button
                    onClick={handleExportCSV}
                    className="px-4 py-2 rounded-full border border-border bg-pearl text-xs uppercase tracking-wider text-ink font-semibold flex items-center gap-1.5 hover:bg-muted transition-colors shrink-0"
                  >
                    <Download className="size-3.5" />
                    Full Orders (CSV)
                  </button>
                </div>
              </div>

              {/* Order Search & Status Filter Bar */}
              <div className="p-4 sm:p-6 bg-muted/20 border-b border-border flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="relative flex-1 sm:max-w-md">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder="Search by Order ID, Customer Name, Phone, or City..."
                    value={orderSearchQuery}
                    onChange={(e) => setOrderSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 rounded-xl border border-border bg-background text-xs text-ink placeholder:text-muted-foreground focus:border-gold focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                  {["All", "Confirmed", "Processing", "Dispatched", "Delivered", "Returned", "Cancelled"].map((status) => (
                    <button
                      key={status}
                      onClick={() => setOrderStatusFilter(status)}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        orderStatusFilter === status
                          ? status === "Cancelled"
                            ? "bg-red-600 text-white font-bold shadow-xs"
                            : status === "Returned"
                            ? "bg-amber-600 text-white font-bold shadow-xs"
                            : "bg-gold text-ink font-bold shadow-xs"
                          : "bg-background border border-border text-muted-foreground hover:text-ink"
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </div>

              {filteredOrders.length === 0 ? (
                <div className="text-center py-16 text-muted-foreground">
                  <Receipt className="size-10 mx-auto text-gold-deep opacity-60 mb-2" />
                  <p className="font-serif text-lg text-ink">
                    {orders.length === 0 ? "No customer orders recorded yet" : "No matching customer orders found"}
                  </p>
                  <p className="text-xs mt-1">
                    {orders.length === 0
                      ? "Live invoices and dispatch records will appear here as orders are placed."
                      : "Try changing your search query or status filter."}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border bg-muted/40 uppercase tracking-wider text-[10px] text-muted-foreground">
                        <th className="py-3 px-5">Invoice #</th>
                        <th className="py-3 px-5">Date</th>
                        <th className="py-3 px-5">Customer & Contact</th>
                        <th className="py-3 px-5">Destination</th>
                        <th className="py-3 px-5">Courier & Tracking</th>
                        <th className="py-3 px-5">Total (PKR)</th>
                        <th className="py-3 px-5">Status</th>
                        <th className="py-3 px-5 text-right">Dispatch & Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {filteredOrders.map((o) => {
                        const isHighRiskCOD = o.paymentMethod === "cod" && o.total >= 15000;
                        const hasIncompletePhone = !o.phone || o.phone.replace(/\D/g, "").length < 10;
                        const hasGiftWrap = o.isGiftWrapped;

                        return (
                          <tr key={o.id} className="hover:bg-muted/20 transition-colors">
                            <td className="py-4 px-5">
                              <p className="font-mono font-bold text-ink">{o.id}</p>
                              <div className="flex flex-col gap-1 mt-1">
                                {isHighRiskCOD && (
                                  <span className="inline-flex items-center gap-1 text-[9px] font-bold text-destructive bg-destructive/10 border border-destructive/30 px-1.5 py-0.5 rounded-md whitespace-nowrap">
                                    <ShieldAlert className="size-2.5" />
                                    High-Value COD (&gt; ₨ 15k)
                                  </span>
                                )}
                                {hasIncompletePhone && (
                                  <span className="inline-flex items-center gap-1 text-[9px] font-semibold text-amber-600 bg-amber-500/10 border border-amber-500/30 px-1.5 py-0.5 rounded-md whitespace-nowrap">
                                    <AlertTriangle className="size-2.5" />
                                    Verify Phone
                                  </span>
                                )}
                                {hasGiftWrap && (
                                  <span className="inline-flex items-center gap-1 text-[9px] font-semibold text-gold-deep bg-pearl border border-gold/40 px-1.5 py-0.5 rounded-md whitespace-nowrap">
                                    <Gift className="size-2.5" />
                                    Wax Gift Sealed
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-4 px-5 text-muted-foreground whitespace-nowrap">{o.date}</td>
                            <td className="py-4 px-5 font-medium text-ink">
                              <p className="font-semibold">{o.customerName}</p>
                              <p className="text-ink/80 font-mono text-[11px]">{o.phone}</p>
                              <p className="text-[10px] text-muted-foreground truncate max-w-[160px]">{o.email}</p>
                            </td>
                          <td className="py-4 px-5 text-muted-foreground">
                            <span className="font-semibold text-ink">{o.city}</span>
                            <p className="text-[10px] truncate max-w-[160px]">{o.address}</p>
                          </td>
                          <td className="py-4 px-5">
                            {o.trackingNumber ? (
                              <div className="space-y-0.5">
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                                  <Truck className="size-2.5" />
                                  {o.courierName || "Express"}
                                </span>
                                <p className="font-mono text-[10px] text-ink font-semibold">{o.trackingNumber}</p>
                              </div>
                            ) : (
                              <span className="text-[10px] text-amber-600 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full font-medium">
                                Awaiting Tracking
                              </span>
                            )}
                          </td>
                          <td className="py-4 px-5 whitespace-nowrap">
                            <span className="font-serif font-bold text-ink block">{formatPKR(o.total)}</span>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              {o.paymentMethod === "jazzcash" ? (
                                <span className="inline-flex items-center text-[9px] font-bold text-red-700 bg-red-500/15 border border-red-500/30 px-1.5 py-0.5 rounded uppercase">
                                  JazzCash
                                </span>
                              ) : o.paymentMethod === "easypaisa" ? (
                                <span className="inline-flex items-center text-[9px] font-bold text-emerald-700 bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 rounded uppercase">
                                  Easypaisa
                                </span>
                              ) : o.paymentMethod === "nayapay" ? (
                                <span className="inline-flex items-center text-[9px] font-bold text-orange-700 bg-orange-500/15 border border-orange-500/30 px-1.5 py-0.5 rounded uppercase">
                                  NayaPay
                                </span>
                              ) : o.paymentMethod === "card" ? (
                                <span className="inline-flex items-center text-[9px] font-bold text-blue-700 bg-blue-500/15 border border-blue-500/30 px-1.5 py-0.5 rounded uppercase">
                                  Card
                                </span>
                              ) : (
                                <span className="inline-flex items-center text-[9px] font-bold text-muted-foreground bg-muted border border-border px-1.5 py-0.5 rounded uppercase">
                                  COD
                                </span>
                              )}

                              {o.paymentStatus === "Paid" ? (
                                <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-emerald-700 bg-emerald-500/15 px-1.5 py-0.5 rounded">
                                  <Check className="size-2.5" /> Paid
                                </span>
                              ) : o.paymentStatus === "Verification Required" ? (
                                <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-amber-700 bg-amber-500/20 border border-amber-500/40 px-1.5 py-0.5 rounded">
                                  <Clock className="size-2.5 text-amber-600" /> Verify
                                </span>
                              ) : (
                                <span className="text-[9px] text-muted-foreground bg-pearl px-1.5 py-0.5 rounded">
                                  Pending COD
                                </span>
                              )}
                            </div>

                            {/* TID badge with 1-click copy */}
                            {o.transactionId && (
                              <div className="flex items-center gap-1 mt-1 text-[10px] font-mono text-ink bg-pearl/80 border border-border/80 px-1.5 py-0.5 rounded w-fit">
                                <span className="truncate max-w-[120px]">TID: {o.transactionId}</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (typeof navigator !== "undefined" && navigator.clipboard) {
                                      navigator.clipboard.writeText(o.transactionId || "");
                                    }
                                    toast.success(`TID ${o.transactionId} copied!`);
                                  }}
                                  className="text-muted-foreground hover:text-gold-deep"
                                  title="Copy TID"
                                >
                                  <Copy className="size-2.5" />
                                </button>
                              </div>
                            )}

                            {/* 1-Click Verification Action Button */}
                            {o.paymentStatus === "Verification Required" && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const toastId = toast.loading(`Saving payment verification for #${o.id}...`);
                                  const res = await updatePaymentStatus(o.id, "Paid");
                                  if (!res.success) {
                                    toast.error(res.error || "Could not save payment status to database.", { id: toastId });
                                  } else {
                                    toast.success(`Your changes are saved! Order #${o.id} marked as Paid.`, { id: toastId });
                                  }
                                }}
                                className="mt-1.5 px-2 py-0.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[9px] uppercase tracking-wider flex items-center gap-1 transition-colors shadow-xs"
                              >
                                <Check className="size-2.5" />
                                Mark as Paid
                              </button>
                            )}
                          </td>
                          <td className="py-4 px-5">
                            <select
                              value={o.orderStatus}
                              onChange={async (e) => {
                                const nextStatus = e.target.value as Order["orderStatus"];
                                const toastId = toast.loading(`Saving Order #${o.id} status (${nextStatus})...`);
                                const res = await updateOrderStatus(o.id, nextStatus);
                                if (!res.success) {
                                  toast.error(res.error || "Could not save order status to database.", { id: toastId });
                                  return;
                                }
                                if (nextStatus === "Cancelled" || nextStatus === "Returned") {
                                  toast.success(
                                    `Your changes are saved! Order ${o.id} marked as ${nextStatus} — stock restored & excluded from revenue.`,
                                    { id: toastId }
                                  );
                                  setTimeout(() => refreshDataFromServer(true), 800);
                                } else {
                                  toast.success(`Your changes are saved! Order ${o.id} status updated to ${nextStatus}.`, { id: toastId });
                                }
                              }}
                              className={`px-2.5 py-1 rounded-full text-[10px] font-bold border cursor-pointer focus:outline-none ${
                                o.orderStatus === "Cancelled"
                                  ? "border-red-500/50 bg-red-500/10 text-red-700"
                                  : o.orderStatus === "Returned"
                                  ? "border-amber-500/50 bg-amber-500/10 text-amber-800"
                                  : o.orderStatus === "Delivered"
                                  ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-800"
                                  : "border-border bg-background text-ink focus:border-gold"
                              }`}
                            >
                              <option value="Confirmed">Confirmed</option>
                              <option value="Processing">Processing</option>
                              <option value="Dispatched">Dispatched</option>
                              <option value="Delivered">Delivered</option>
                              <option value="Returned">Returned</option>
                              <option value="Cancelled">Cancelled</option>
                            </select>
                          </td>
                          <td className="py-4 px-5 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => printDeliveryLabel(o)}
                                className="p-1.5 rounded-lg border border-gold bg-gold/15 text-ink hover:bg-gold transition-colors cursor-pointer"
                                title={`Print Delivery Parcel Slip & Customer Details for Order #${o.id}`}
                              >
                                <Printer className="size-4 text-gold-deep" />
                              </button>
                              <button
                                onClick={() => {
                                  setDispatchOrder(o);
                                  setCourierNameInput(o.courierName || "TCS Express");
                                  setTrackingNumberInput(o.trackingNumber || "");
                                }}
                                className="p-1.5 rounded-lg border border-gold/40 text-gold-deep hover:bg-gold hover:text-ink transition-colors"
                                title="Dispatch with Courier Tracking & WhatsApp Alert"
                              >
                                <Truck className="size-4" />
                              </button>
                              <button
                                onClick={() => handleSendWhatsAppNotification(o)}
                                className="p-1.5 rounded-lg border border-emerald-500/30 text-emerald-600 hover:bg-emerald-500/10 transition-colors"
                                title="Send WhatsApp Order Alert to Customer"
                              >
                                <MessageCircle className="size-4" />
                              </button>
                              <Link
                                to="/invoice/$orderId"
                                params={{ orderId: o.id }}
                                className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-ink hover:bg-muted transition-colors"
                                title="View & Print Official Invoice"
                              >
                                <Receipt className="size-4" />
                              </Link>
                              <button
                                type="button"
                                onClick={() => handleResendOrderEmail(o.id)}
                                disabled={resendingOrderId === o.id}
                                className="p-1.5 rounded-lg border border-sky-500/30 text-sky-600 hover:bg-sky-500/10 transition-colors disabled:opacity-50 cursor-pointer"
                                title={`Send / Resend Order #${o.id} Invoice & Confirmation Email`}
                              >
                                {resendingOrderId === o.id ? (
                                  <Loader2 className="size-4 animate-spin text-sky-600" />
                                ) : (
                                  <Mail className="size-4" />
                                )}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Courier Dispatch & Tracking Modal */}
            {dispatchOrder && (
              <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
                <div className="max-w-md w-full rounded-2xl sm:rounded-3xl border border-gold/40 bg-card p-5 sm:p-7 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
                  <div className="flex items-center justify-between pb-3 border-b border-border">
                    <div className="flex items-center gap-2">
                      <Truck className="size-5 text-gold-deep" />
                      <h3 className="font-serif text-xl text-ink font-bold">Dispatch Order #{dispatchOrder.id}</h3>
                    </div>
                    <button
                      onClick={() => setDispatchOrder(null)}
                      className="size-7 rounded-full hover:bg-muted grid place-items-center text-muted-foreground"
                    >
                      <X className="size-4" />
                    </button>
                  </div>

                  <div className="p-3 rounded-2xl bg-pearl/60 border border-border/80 text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <p><span className="font-semibold text-ink">Customer:</span> {dispatchOrder.customerName} ({dispatchOrder.phone})</p>
                      <button
                        type="button"
                        onClick={() =>
                          printDeliveryLabel({
                            ...dispatchOrder,
                            courierName: courierNameInput || dispatchOrder.courierName,
                            trackingNumber: trackingNumberInput || dispatchOrder.trackingNumber,
                          })
                        }
                        className="px-2.5 py-1 rounded-full bg-gold/20 border border-gold text-[10px] font-bold text-ink hover:bg-gold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="size-3 text-gold-deep" />
                        Print Delivery Slip
                      </button>
                    </div>
                    <p><span className="font-semibold text-ink">Address:</span> {dispatchOrder.address}</p>
                    <p><span className="font-semibold text-ink">Destination:</span> {dispatchOrder.city}</p>
                    <p><span className="font-semibold text-ink">COD Amount:</span> {dispatchOrder.paymentMethod === "cod" ? formatPKR(dispatchOrder.total) : "Paid Online"}</p>
                  </div>

                  <form onSubmit={handleConfirmDispatch} className="space-y-4">
                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                        Select Courier Service *
                      </label>
                      <select
                        value={courierNameInput}
                        onChange={(e) => setCourierNameInput(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-xs font-semibold text-ink focus:border-gold focus:outline-none"
                      >
                        <option value="TCS Express">TCS Express (Nationwide Express)</option>
                        <option value="Leopards Courier">Leopards Courier</option>
                        <option value="Trax Logistics">Trax Logistics</option>
                        <option value="PostEx">PostEx Courier</option>
                        <option value="M&P Express">M&P Express Logistics</option>
                        <option value="Call Courier">Call Courier</option>
                        <option value="Rider Hand Delivery">Rider Hand Delivery (Local)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                        Consignment / Tracking Number *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. 77291823901"
                        value={trackingNumberInput}
                        onChange={(e) => setTrackingNumberInput(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl border border-border bg-background font-mono text-sm font-bold text-ink focus:border-gold focus:outline-none"
                      />
                    </div>

                    <div className="pt-2 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setDispatchOrder(null)}
                        className="flex-1 py-2.5 rounded-full border border-border text-xs uppercase tracking-wider font-semibold text-muted-foreground hover:bg-muted"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="flex-1 btn-gold btn-gold-hover py-2.5 rounded-full text-xs uppercase tracking-wider font-bold shadow-md flex items-center justify-center gap-1.5"
                      >
                        <MessageCircle className="size-3.5" />
                        Dispatch & Alert
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: VIP CLIENTS & CRM DIRECTORY */}
        {activeTab === "customers" && (
          <div className="space-y-6">
            {/* 1. CRM Top Executive Header */}
            <div className="rounded-3xl border border-border/80 bg-card p-6 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="p-2 rounded-xl bg-gold/15 text-gold-deep border border-gold/30">
                    <Users className="size-5" />
                  </span>
                  <div>
                    <h2 className="font-serif text-2xl text-ink font-bold">
                      Luxury Patron CRM & Client Intelligence
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Customer lifetime value analysis, tier segmentation, regional demand mapping, and concierge relations.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
                <button
                  onClick={handleExportCrmCsv}
                  className="px-4 py-2 rounded-xl border border-gold/40 bg-pearl hover:bg-gold/10 text-xs font-bold text-ink flex items-center gap-2 transition-all shadow-xs cursor-pointer"
                  title="Export complete patron database as CSV"
                >
                  <Download className="size-3.5 text-gold-deep" />
                  Export CRM CSV
                </button>
                <div className="relative flex-1 md:w-64">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder="Search name, phone, city..."
                    value={customerSearchQuery}
                    onChange={(e) => setCustomerSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 rounded-xl border border-border bg-background text-xs text-ink placeholder:text-muted-foreground focus:border-gold focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* 2. Top Metrics Cards Ribbon */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-5 rounded-3xl bg-card border border-border/80 shadow-xs relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Total Patron LTV</span>
                  <DollarSign className="size-4 text-gold-deep" />
                </div>
                <p className="font-serif text-2xl font-bold text-ink mt-2">{formatPKR(totalCustomerLTV)}</p>
                <p className="text-[11px] text-muted-foreground mt-1 flex items-center gap-1">
                  <span className="text-emerald-600 font-semibold">{uniqueCustomers.length}</span> recorded patrons
                </p>
              </div>

              <div className="p-5 rounded-3xl bg-card border border-border/80 shadow-xs relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Average Spend / Patron</span>
                  <Award className="size-4 text-gold-deep" />
                </div>
                <p className="font-serif text-2xl font-bold text-gold-deep mt-2">{formatPKR(avgCustomerLTV)}</p>
                <p className="text-[11px] text-muted-foreground mt-1">Average lifetime value across clients</p>
              </div>

              <div className="p-5 rounded-3xl bg-card border border-border/80 shadow-xs relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Repeat Retention</span>
                  <TrendingUp className="size-4 text-emerald-600" />
                </div>
                <p className="font-serif text-2xl font-bold text-emerald-600 mt-2">{repeatRatePercent}%</p>
                <p className="text-[11px] text-muted-foreground mt-1">
                  <span className="font-semibold text-ink">{repeatCustomerCount}</span> multi-order collectors
                </p>
              </div>

              <div className="p-5 rounded-3xl bg-card border border-border/80 shadow-xs relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Top Luxury Hub</span>
                  <MapPin className="size-4 text-gold-deep" />
                </div>
                <p className="font-serif text-2xl font-bold text-ink mt-2 truncate">
                  {topCity ? topCity[0] : "Pakistan"}
                </p>
                <p className="text-[11px] text-muted-foreground mt-1 truncate">
                  {topCity ? `${formatPKR(topCity[1].revenue)} · ${topCity[1].count} orders` : "Awaiting orders"}
                </p>
              </div>
            </div>

            {/* 3. Interactive CRM Graphs Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 min-w-0">
              {/* GRAPH 1: Client Loyalty Tier Breakdown & Share of Revenue */}
              <div className="rounded-3xl border border-border/80 bg-card p-6 shadow-xs space-y-4 min-w-0 overflow-hidden">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-serif text-lg font-bold text-ink flex items-center gap-2">
                      <Award className="size-4 text-gold-deep" />
                      Client Tier & Loyalty Distribution
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      Connoisseur segmentation by lifetime spending brackets
                    </p>
                  </div>
                </div>

                {crmTierChartData.length === 0 ? (
                  <div className="h-64 grid place-items-center text-xs text-muted-foreground">
                    No client tier data yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 items-center gap-4 min-w-0">
                    <div className="h-60 w-full min-w-0 relative">
                      <ResponsiveContainer width="100%" height={240} debounce={50}>
                        <RechartsPieChart>
                          <Pie
                            data={crmTierChartData}
                            cx="50%"
                            cy="50%"
                            innerRadius={55}
                            outerRadius={85}
                            paddingAngle={5}
                            dataKey="count"
                            isAnimationActive={false}
                          >
                            {crmTierChartData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.color} stroke="transparent" />
                            ))}
                          </Pie>
                          <RechartsTooltip
                            formatter={(value: any, _name: any, item: any) => [
                              `${value} Patrons (${formatPKR(item.payload.revenue)})`,
                              item.payload.name
                            ]}
                            contentStyle={{
                              backgroundColor: "rgba(20, 20, 22, 0.95)",
                              borderColor: "rgba(212, 175, 55, 0.4)",
                              borderRadius: "1rem",
                              fontSize: "12px",
                              color: "#fff",
                            }}
                          />
                        </RechartsPieChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="space-y-2.5 min-w-0">
                      {crmTierChartData.map((tier) => (
                        <div key={tier.name} className="p-2.5 rounded-2xl bg-pearl/60 border border-border/60 flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="size-3 rounded-full shrink-0" style={{ backgroundColor: tier.color }} />
                            <div className="min-w-0">
                              <p className="font-semibold text-ink truncate">{tier.name}</p>
                              <p className="text-[10px] text-muted-foreground">{tier.count} {tier.count === 1 ? "client" : "clients"}</p>
                            </div>
                          </div>
                          <span className="font-serif font-bold text-gold-deep text-xs shrink-0">
                            {formatPKR(tier.revenue)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* GRAPH 2: Regional Luxury Fragrance Demand (City Ranking) */}
              <div className="rounded-3xl border border-border/80 bg-card p-6 shadow-xs space-y-4 min-w-0 overflow-hidden">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-serif text-lg font-bold text-ink flex items-center gap-2">
                      <MapPin className="size-4 text-gold-deep" />
                      Regional Demand by City (PKR Revenue)
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      Top luxury markets in Pakistan ranked by customer sales
                    </p>
                  </div>
                </div>

                {crmCityChartData.length === 0 ? (
                  <div className="h-64 grid place-items-center text-xs text-muted-foreground">
                    No city data yet.
                  </div>
                ) : (
                  <div className="h-60 w-full min-w-0 relative">
                    <ResponsiveContainer width="100%" height={240} debounce={50}>
                      <BarChart data={crmCityChartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.15} vertical={false} />
                        <XAxis dataKey="city" tick={{ fontSize: 11, fill: "var(--color-muted-foreground, #888)" }} />
                        <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground, #888)" }} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                        <RechartsTooltip
                          formatter={(value: any) => [formatPKR(Number(value)), "Revenue"]}
                          contentStyle={{
                            backgroundColor: "rgba(20, 20, 22, 0.95)",
                            borderColor: "rgba(212, 175, 55, 0.4)",
                            borderRadius: "1rem",
                            fontSize: "12px",
                            color: "#fff",
                          }}
                        />
                        <Bar dataKey="revenue" fill="#D4AF37" radius={[6, 6, 0, 0]} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              {/* GRAPH 3: Purchase Frequency & Retention Funnel */}
              <div className="rounded-3xl border border-border/80 bg-card p-6 shadow-xs space-y-4 min-w-0 overflow-hidden">
                <div>
                  <h3 className="font-serif text-lg font-bold text-ink flex items-center gap-2">
                    <TrendingUp className="size-4 text-emerald-600" />
                    Customer Order Frequency Funnel
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    Single-purchase vs repeat collector loyalty conversion
                  </p>
                </div>

                <div className="h-56 w-full min-w-0 relative">
                  <ResponsiveContainer width="100%" height={224} debounce={50}>
                    <BarChart data={crmFrequencyChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.15} vertical={false} />
                      <XAxis dataKey="tier" tick={{ fontSize: 11, fill: "var(--color-muted-foreground, #888)" }} />
                      <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground, #888)" }} allowDecimals={false} />
                      <RechartsTooltip
                        formatter={(value: any) => [`${value} Patrons`, "Count"]}
                        contentStyle={{
                          backgroundColor: "rgba(20, 20, 22, 0.95)",
                          borderColor: "rgba(16, 185, 129, 0.4)",
                          borderRadius: "1rem",
                          fontSize: "12px",
                          color: "#fff",
                        }}
                      />
                      <Bar dataKey="patrons" fill="#10B981" radius={[6, 6, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* GRAPH 4: Cumulative Customer LTV Growth Curve */}
              <div className="rounded-3xl border border-border/80 bg-card p-6 shadow-xs space-y-4 min-w-0 overflow-hidden">
                <div>
                  <h3 className="font-serif text-lg font-bold text-ink flex items-center gap-2">
                    <Sparkles className="size-4 text-gold-deep" />
                    Cumulative Lifetime Value Growth
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    Historical progression of client order value
                  </p>
                </div>

                <div className="h-56 w-full min-w-0 relative">
                  <ResponsiveContainer width="100%" height={224} debounce={50}>
                    <AreaChart data={crmLtvCurveData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                      <defs>
                        <linearGradient id="crmGoldGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#D4AF37" stopOpacity={0.4} />
                          <stop offset="95%" stopColor="#D4AF37" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.15} vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: "var(--color-muted-foreground, #888)" }} />
                      <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground, #888)" }} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                      <RechartsTooltip
                        formatter={(value: any) => [formatPKR(Number(value)), "Cumulative LTV"]}
                        contentStyle={{
                          backgroundColor: "rgba(20, 20, 22, 0.95)",
                          borderColor: "rgba(212, 175, 55, 0.4)",
                          borderRadius: "1rem",
                          fontSize: "12px",
                          color: "#fff",
                        }}
                      />
                      <Area type="monotone" dataKey="cumulativeLTV" stroke="#D4AF37" strokeWidth={2.5} fillOpacity={1} fill="url(#crmGoldGradient)" isAnimationActive={false} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* 4. CRM Patron Directory Table with Filter Chips */}
            <div className="rounded-3xl border border-border/80 bg-card overflow-hidden shadow-xs space-y-4">
              <div className="p-6 border-b border-border flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                  <h3 className="font-serif text-xl font-bold text-ink flex items-center gap-2">
                    <Users className="size-5 text-gold-deep" />
                    Patron Directory & Concierge Actions
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Click any client row to inspect their dossier, order history, and private sommelier notes.
                  </p>
                </div>

                {/* Segmentation Filters Bar */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none w-full sm:w-auto">
                  {[
                    { id: "all", label: `All (${uniqueCustomers.length})` },
                    { id: "whales", label: `👑 VIP (₨ 15k+) (${uniqueCustomers.filter(c => c.totalSpent >= 15000).length})` },
                    { id: "repeat", label: `🔄 Repeat (${repeatCustomerCount})` },
                    { id: "new", label: `🌟 New (${uniqueCustomers.filter(c => c.orderCount === 1).length})` },
                  ].map((seg) => (
                    <button
                      key={seg.id}
                      onClick={() => setCustomerSegment(seg.id as any)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                        customerSegment === seg.id
                          ? "bg-gold text-ink shadow-xs"
                          : "bg-background border border-border/80 text-muted-foreground hover:text-ink"
                      }`}
                    >
                      {seg.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredCustomers.length === 0 ? (
                <div className="text-center py-16 text-muted-foreground">
                  <Users className="size-10 mx-auto text-gold-deep opacity-60 mb-2" />
                  <p className="font-serif text-lg text-ink">
                    {uniqueCustomers.length === 0 ? "No customer profiles recorded yet" : "No customer profiles match your search"}
                  </p>
                  <p className="text-xs mt-1">
                    {uniqueCustomers.length === 0
                      ? "Customer records are automatically created as customers place orders."
                      : "Try clearing filters or search terms."}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border bg-muted/40 uppercase tracking-wider text-[10px] text-muted-foreground">
                        <th className="py-3 px-6">Client Profile</th>
                        <th className="py-3 px-6">Contact & WhatsApp</th>
                        <th className="py-3 px-6">Primary City</th>
                        <th className="py-3 px-6">Orders</th>
                        <th className="py-3 px-6">Lifetime Value</th>
                        <th className="py-3 px-6">Loyalty Tier</th>
                        <th className="py-3 px-6 text-right">Concierge Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {filteredCustomers.map((c) => {
                        const isRoyalVIP = c.totalSpent >= 30000;
                        const isGold = c.totalSpent >= 15000 && c.totalSpent < 30000;
                        const isSilver = c.totalSpent >= 7000 && c.totalSpent < 15000;
                        const cleanPhone = c.phone.replace(/[^0-9]/g, "");
                        const formattedPhone = cleanPhone.startsWith("0") ? "92" + cleanPhone.slice(1) : cleanPhone;
                        const hasNotes = !!customerNotes[c.key];

                        return (
                          <tr
                            key={c.key}
                            onClick={() => {
                              setSelectedCustomer(c);
                              setCrmNoteDraft(customerNotes[c.key] || "");
                            }}
                            className="hover:bg-muted/20 transition-colors cursor-pointer group"
                          >
                            <td className="py-4 px-6">
                              <div className="flex items-center gap-3">
                                <div className="size-10 rounded-full bg-pearl border border-gold/40 grid place-items-center font-serif text-sm font-bold text-gold-deep shrink-0">
                                  {c.name.charAt(0).toUpperCase()}
                                </div>
                                <div>
                                  <div className="flex items-center gap-1.5">
                                    <p className="font-serif text-sm font-bold text-ink group-hover:text-gold-deep transition-colors">
                                      {c.name}
                                    </p>
                                    {hasNotes && (
                                      <span className="size-1.5 rounded-full bg-gold inline-block" title="Has internal staff note" />
                                    )}
                                  </div>
                                  <p className="text-[10px] text-muted-foreground truncate max-w-[160px]">{c.email || "No email"}</p>
                                </div>
                              </div>
                            </td>
                            <td className="py-4 px-6" onClick={(e) => e.stopPropagation()}>
                              <a
                                href={`https://wa.me/${formattedPhone}`}
                                target="_blank"
                                rel="noreferrer"
                                className="font-mono text-ink font-semibold hover:text-emerald-600 flex items-center gap-1 transition-colors"
                              >
                                <MessageCircle className="size-3.5 text-emerald-600" />
                                {c.phone}
                              </a>
                              <p className="text-[10px] text-muted-foreground mt-0.5">Last order: {c.lastOrderDate}</p>
                            </td>
                            <td className="py-4 px-6 text-ink font-medium">
                              <span className="flex items-center gap-1">
                                <MapPin className="size-3 text-gold-deep" />
                                {c.city}
                              </span>
                              <p className="text-[10px] text-muted-foreground truncate max-w-[150px]">{c.address}</p>
                            </td>
                            <td className="py-4 px-6 font-mono font-bold text-ink">
                              {c.orderCount} {c.orderCount === 1 ? "order" : "orders"}
                            </td>
                            <td className="py-4 px-6 font-serif text-sm font-bold text-ink">
                              {formatPKR(c.totalSpent)}
                            </td>
                            <td className="py-4 px-6">
                              {isRoyalVIP ? (
                                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 border border-amber-500/40 inline-flex items-center gap-1">
                                  👑 Royal VIP
                                </span>
                              ) : isGold ? (
                                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-gold/20 text-ink border border-gold/40 inline-flex items-center gap-1">
                                  💎 Gold Tier
                                </span>
                              ) : isSilver ? (
                                <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 border border-emerald-500/40 inline-flex items-center gap-1">
                                  🌟 Silver Tier
                                </span>
                              ) : (
                                <span className="px-2.5 py-1 rounded-full text-[10px] font-medium bg-muted text-muted-foreground border border-border inline-flex items-center gap-1">
                                  ⭐ Valued Client
                                </span>
                              )}
                            </td>
                            <td className="py-4 px-6 text-right" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => {
                                    setSelectedCustomer(c);
                                    setCrmNoteDraft(customerNotes[c.key] || "");
                                  }}
                                  className="px-3 py-1.5 rounded-full border border-gold/40 bg-pearl hover:bg-gold/15 text-ink text-[11px] font-bold inline-flex items-center gap-1 transition-all cursor-pointer"
                                >
                                  <FileSpreadsheet className="size-3 text-gold-deep" />
                                  Dossier
                                </button>
                                <button
                                  onClick={() => {
                                    const message = `Assalam-o-Alaikum ${c.name}!\n\nAs one of our most valued clients at *M.shaies Haute Parfumerie*, we would love to extend an exclusive privilege voucher code: *${settings.announcementCode || "VIP10"}* for your next signature attar order.\n\nExplore our latest creations: ${typeof window !== "undefined" ? window.location.origin : ""}/shop\n\nWarm regards,\nM.shaies Concierge`;
                                    window.open(`https://wa.me/${formattedPhone}?text=${encodeURIComponent(message)}`, "_blank");
                                  }}
                                  className="px-3 py-1.5 rounded-full border border-emerald-500/30 text-emerald-600 hover:bg-emerald-500/10 text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                                  title="Send VIP WhatsApp Privilege Message"
                                >
                                  <MessageCircle className="size-3.5" />
                                  VIP WhatsApp
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* 5. Patron Dossier Modal */}
            {selectedCustomer && (
              <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-card border border-gold/40 rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6 sm:p-8 space-y-6 animate-in fade-in zoom-in-95 duration-200">
                  {/* Modal Header */}
                  <div className="flex items-start justify-between border-b border-border/80 pb-4">
                    <div className="flex items-center gap-3">
                      <div className="size-14 rounded-2xl bg-pearl border border-gold/40 grid place-items-center font-serif text-xl font-bold text-gold-deep shrink-0">
                        {selectedCustomer.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-serif text-2xl font-bold text-ink">{selectedCustomer.name}</h3>
                          {selectedCustomer.totalSpent >= 30000 ? (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 border border-amber-500/40">
                              👑 Royal VIP
                            </span>
                          ) : selectedCustomer.totalSpent >= 15000 ? (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-gold/20 text-ink border border-gold/40">
                              💎 Gold Tier
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-muted text-muted-foreground border border-border">
                              ⭐ Valued Patron
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                          <MapPin className="size-3 text-gold-deep" /> {selectedCustomer.city} · Registered Patron
                        </p>
                      </div>
                    </div>

                    <button
                      onClick={() => setSelectedCustomer(null)}
                      className="size-8 rounded-full border border-border grid place-items-center text-muted-foreground hover:text-ink hover:border-gold transition-colors cursor-pointer"
                    >
                      <X className="size-4" />
                    </button>
                  </div>

                  {/* Patron Highlights Grid */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-2xl bg-pearl/60 border border-border/60">
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Total Spend</p>
                      <p className="font-serif text-lg font-bold text-gold-deep mt-0.5">{formatPKR(selectedCustomer.totalSpent)}</p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-pearl/60 border border-border/60">
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Orders</p>
                      <p className="font-serif text-lg font-bold text-ink mt-0.5">{selectedCustomer.orderCount} Flacons</p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-pearl/60 border border-border/60">
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Avg / Order</p>
                      <p className="font-serif text-lg font-bold text-ink mt-0.5">
                        {formatPKR(Math.round(selectedCustomer.totalSpent / Math.max(1, selectedCustomer.orderCount)))}
                      </p>
                    </div>
                  </div>

                  {/* Contact Info Card */}
                  <div className="p-4 rounded-2xl bg-background border border-border/70 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">WhatsApp / Phone:</span>
                      <a
                        href={`https://wa.me/${selectedCustomer.phone.replace(/[^0-9]/g, "").startsWith("0") ? "92" + selectedCustomer.phone.replace(/[^0-9]/g, "").slice(1) : selectedCustomer.phone.replace(/[^0-9]/g, "")}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono font-bold text-emerald-600 hover:underline flex items-center gap-1"
                      >
                        <MessageCircle className="size-3.5" /> {selectedCustomer.phone}
                      </a>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Email:</span>
                      <span className="font-medium text-ink">{selectedCustomer.email || "Not provided"}</span>
                    </div>
                    <div className="flex items-start justify-between gap-4">
                      <span className="text-muted-foreground shrink-0">Delivery Address:</span>
                      <span className="font-medium text-ink text-right">{selectedCustomer.address}, {selectedCustomer.city}</span>
                    </div>
                  </div>

                  {/* Private Staff Note */}
                  <div className="space-y-2">
                    <label className="block text-xs uppercase tracking-wider font-bold text-ink flex items-center gap-1.5">
                      <Edit3 className="size-3 text-gold-deep" />
                      Staff Sommelier Notes & Client Preferences
                    </label>
                    <textarea
                      rows={2}
                      value={crmNoteDraft}
                      onChange={(e) => setCrmNoteDraft(e.target.value)}
                      placeholder="e.g. Client prefers aged Cambodian oud notes, Taif Rose lover, sends gifts to family in Islamabad..."
                      className="w-full p-3 rounded-2xl border border-border bg-background text-xs text-ink placeholder:text-muted-foreground focus:border-gold focus:outline-none"
                    />
                    <div className="flex justify-end">
                      <button
                        onClick={async () => {
                          const token = typeof sessionStorage !== "undefined" ? sessionStorage.getItem("mshaies_admin_token") : null;
                          if (!token) {
                            toast.error("Your admin session expired. Please sign in again.");
                            return;
                          }
                          const prevNotes = customerNotes;
                          const updated = { ...customerNotes, [selectedCustomer.key]: crmNoteDraft };
                          setCustomerNotes(updated);
                          const toastId = toast.loading("Saving staff note to database...");
                          try {
                            const res = await saveCrmNotesServerFn({ data: { authToken: token, notes: updated } });
                            if (!res?.success) {
                              setCustomerNotes(prevNotes);
                              toast.error(res?.error || "Could not save staff note to database.", { id: toastId });
                              return;
                            }
                            if (typeof window !== "undefined") {
                              localStorage.setItem("mshaies_crm_notes", JSON.stringify(updated));
                            }
                            toast.success(`Your changes are saved! Staff note for ${selectedCustomer.name} saved to database.`, { id: toastId });
                          } catch (err: any) {
                            setCustomerNotes(prevNotes);
                            toast.error(err?.message || "Network error while saving staff note.", { id: toastId });
                          }
                        }}
                        className="px-4 py-1.5 rounded-full btn-gold text-xs font-bold shadow-xs cursor-pointer"
                      >
                        Save Note
                      </button>
                    </div>
                  </div>

                  {/* Order History Timeline */}
                  <div className="space-y-3">
                    <h4 className="font-serif text-sm font-bold text-ink flex items-center gap-2">
                      <Receipt className="size-4 text-gold-deep" />
                      Complete Order History ({selectedCustomer.orders.length})
                    </h4>
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {selectedCustomer.orders.map((ord) => (
                        <div key={ord.id} className="p-3 rounded-2xl border border-border/60 bg-pearl/40 flex items-center justify-between text-xs">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-ink">{ord.id}</span>
                              <span className="text-[10px] text-muted-foreground">· {ord.date}</span>
                              <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-gold/15 text-ink border border-gold/30">
                                {ord.orderStatus}
                              </span>
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                              {ord.items.map((i) => `${i.name} (${i.volume || "12ml"}) ×${i.qty}`).join(", ")}
                            </p>
                          </div>
                          <span className="font-serif font-bold text-ink text-sm shrink-0">
                            {formatPKR(ord.total)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Concierge Triggers Footer */}
                  <div className="pt-2 border-t border-border/80 flex flex-wrap items-center justify-between gap-3">
                    <button
                      onClick={() => {
                        const cleanPhone = selectedCustomer.phone.replace(/[^0-9]/g, "");
                        const formattedPhone = cleanPhone.startsWith("0") ? "92" + cleanPhone.slice(1) : cleanPhone;
                        const msg = `Assalam-o-Alaikum ${selectedCustomer.name}!\n\nThis is the Private Concierge at *M.shaies Haute Parfumerie*. How can we assist you with your fragrance curation today?`;
                        window.open(`https://wa.me/${formattedPhone}?text=${encodeURIComponent(msg)}`, "_blank");
                      }}
                      className="px-4 py-2 rounded-full border border-emerald-500/40 text-emerald-600 hover:bg-emerald-500/10 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <MessageCircle className="size-3.5" />
                      Open WhatsApp Chat
                    </button>
                    <button
                      onClick={() => setSelectedCustomer(null)}
                      className="px-5 py-2 rounded-full bg-muted text-ink text-xs font-semibold hover:bg-muted/80 transition-colors cursor-pointer"
                    >
                      Close Dossier
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB: AUDIT TRAIL & ACTIVITY LOGS ("Admin ne kya change kiya") */}
        {activeTab === "audit" && (
          <div className="rounded-3xl border border-border/80 bg-card overflow-hidden shadow-sm space-y-6">
            <div className="p-6 border-b border-border flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h2 className="font-serif text-2xl text-ink font-bold flex items-center gap-2">
                  <History className="size-6 text-gold-deep" />
                  Staff Audit & Activity Logs
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Real-time accountability trail recording stock edits, product creations, order status updates, and settings changes.
                </p>
              </div>

              <div className="flex items-center gap-2.5 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search logs by action or keyword..."
                    value={auditSearchQuery}
                    onChange={(e) => setAuditSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-border bg-background text-ink placeholder-muted-foreground focus:outline-none focus:border-gold"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([JSON.stringify(auditLogs, null, 2)], { type: "application/json" });
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement("a");
                    link.href = url;
                    link.setAttribute("download", `mshaies-audit-trail-${new Date().toISOString().slice(0, 10)}.json`);
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    toast.success("Exported audit activity logs!");
                  }}
                  className="px-3.5 py-2 rounded-xl border border-border text-xs font-semibold text-ink bg-pearl/60 hover:bg-gold/20 flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Download className="size-3.5 text-gold-deep" />
                  <span>Export</span>
                </button>
              </div>
            </div>

            {/* Category Filter Chips */}
            <div className="px-6 flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mr-1">
                Category:
              </span>
              {["All", "Product", "Stock", "Order", "Discount", "Settings", "System"].map((cat) => {
                const count = cat === "All" ? auditLogs.length : auditLogs.filter((l) => l.category === cat).length;
                return (
                  <button
                    key={cat}
                    onClick={() => setAuditCategoryFilter(cat)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                      auditCategoryFilter === cat
                        ? "bg-gold text-ink shadow-xs"
                        : "bg-background border border-border/80 text-muted-foreground hover:text-ink"
                    }`}
                  >
                    {cat} ({count})
                  </button>
                );
              })}
            </div>

            {/* Audit Logs Table */}
            {auditLogs.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <History className="size-10 mx-auto text-gold-deep opacity-60 mb-2" />
                <p className="font-serif text-lg text-ink">No activity records found</p>
                <p className="text-xs mt-1">Actions performed across the admin panel will be logged here in chronological order.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border bg-muted/40 uppercase tracking-wider text-[10px] text-muted-foreground">
                      <th className="py-3 px-6">Timestamp</th>
                      <th className="py-3 px-6">Staff Member</th>
                      <th className="py-3 px-6">Category</th>
                      <th className="py-3 px-6">Action</th>
                      <th className="py-3 px-6">Detailed Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {auditLogs
                      .filter((l) => {
                        const matchesCategory = auditCategoryFilter === "All" || l.category === auditCategoryFilter;
                        const matchesSearch =
                          l.action.toLowerCase().includes(auditSearchQuery.toLowerCase()) ||
                          l.details.toLowerCase().includes(auditSearchQuery.toLowerCase()) ||
                          (l.user && l.user.toLowerCase().includes(auditSearchQuery.toLowerCase()));
                        return matchesCategory && matchesSearch;
                      })
                      .map((log) => {
                        const badgeColor =
                          log.category === "Product"
                            ? "bg-purple-500/10 text-purple-700 border-purple-500/30"
                            : log.category === "Stock"
                            ? "bg-blue-500/10 text-blue-700 border-blue-500/30"
                            : log.category === "Order"
                            ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/30"
                            : log.category === "Discount"
                            ? "bg-amber-500/10 text-amber-700 border-amber-500/30"
                            : log.category === "Settings"
                            ? "bg-gold/20 text-ink border-gold/40"
                            : "bg-muted text-muted-foreground border-border";

                        return (
                          <tr key={log.id} className="hover:bg-muted/20 transition-colors">
                            <td className="py-4 px-6 text-muted-foreground whitespace-nowrap font-mono text-[11px]">
                              {new Date(log.timestamp).toLocaleString("en-US", {
                                dateStyle: "short",
                                timeStyle: "medium",
                              })}
                            </td>
                            <td className="py-4 px-6 font-semibold text-ink whitespace-nowrap">
                              {log.user || "Staff Admin"}
                            </td>
                            <td className="py-4 px-6">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border inline-block ${badgeColor}`}>
                                {log.category}
                              </span>
                            </td>
                            <td className="py-4 px-6 font-bold text-ink">
                              {log.action}
                            </td>
                            <td className="py-4 px-6 text-muted-foreground">
                              {log.details}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: BANNER STUDIO (MAIN PROMOTIONAL BANNER & TOP ANNOUNCEMENT BAR) */}
        {activeTab === "banner" && (
          <div className="space-y-6 max-w-5xl">
            {/* Top Header & Quick Save Bar */}
            <div className="rounded-3xl border border-gold/40 bg-card p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold/15 text-gold-deep text-[11px] font-bold uppercase tracking-wider mb-1.5">
                  <Sparkles className="size-3.5" />
                  <span>Storefront Banner Studio · Direct Supabase Sync</span>
                </div>
                <h2 className="font-serif text-2xl text-ink font-bold">
                  Website Banners & Visual Customizer
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Your website has <strong>2 different banner locations</strong>. Select a banner below to upload pictures, customize its size & style, or turn it ON/OFF.
                </p>
              </div>

              <div className="flex flex-col items-stretch sm:items-end gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={isSavingSettings}
                  onClick={handleSaveSettings}
                  className="btn-gold btn-gold-hover px-6 py-3 rounded-full text-xs uppercase tracking-widest font-bold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer shadow-sm"
                >
                  <Check className="size-4" />
                  <span>{isSavingSettings ? "Saving to Database..." : "Save Banner Settings to Website"}</span>
                </button>
                {lastSavedStatus && (
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/30 self-center sm:self-end">
                    <CheckCircle2 className="size-3" />
                    <span>{lastSavedStatus}</span>
                  </div>
                )}
              </div>
            </div>

            {/* 2-Card Visual Banner Location Switcher */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Selector Card 1: Main Storefront Promotional Banner */}
              <button
                type="button"
                onClick={() => setActiveBannerSubTab("main-banner")}
                className={`p-5 rounded-3xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                  activeBannerSubTab === "main-banner"
                    ? "border-gold bg-gradient-to-br from-card via-pearl/70 to-gold/10 shadow-md"
                    : "border-border bg-card/70 hover:border-gold/50 opacity-85 hover:opacity-100"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="size-10 rounded-2xl bg-gold/20 border border-gold/40 grid place-items-center text-gold-deep shrink-0">
                      <ImageIcon className="size-5" />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-gold-deep block">
                        Banner Location #1 (Main Graphic)
                      </span>
                      <h3 className="font-serif text-base sm:text-lg font-bold text-ink leading-tight">
                        Main Storefront Promotional Banner
                      </h3>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                      settingsForm.heroBannerActive !== false
                        ? "bg-emerald-500/15 text-emerald-800 border border-emerald-500/30"
                        : "bg-zinc-500/15 text-zinc-600 border border-zinc-500/30"
                    }`}
                  >
                    {settingsForm.heroBannerActive !== false ? "● LIVE" : "○ HIDDEN"}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  The large picture or offer banner displayed <strong>below the Hero on the Home page</strong> and at the <strong>top of Shop, Attars, Perfumes, Watches & Product pages</strong>.
                </p>
                <div className="flex items-center justify-between pt-1 border-t border-border/50 text-[11px] font-bold text-gold-deep">
                  <span>
                    {hasCustomHeroBannerGraphic(settingsForm.heroBannerImage)
                      ? "✓ Custom Picture Uploaded in Database"
                      : "Using Text / Offer Template"}
                  </span>
                  <span>{activeBannerSubTab === "main-banner" ? "Editing Now →" : "Click to Customize →"}</span>
                </div>
              </button>

              {/* Selector Card 2: Top Header Announcement Bar */}
              <button
                type="button"
                onClick={() => setActiveBannerSubTab("top-bar")}
                className={`p-5 rounded-3xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                  activeBannerSubTab === "top-bar"
                    ? "border-gold bg-gradient-to-br from-card via-pearl/70 to-gold/10 shadow-md"
                    : "border-border bg-card/70 hover:border-gold/50 opacity-85 hover:opacity-100"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="size-10 rounded-2xl bg-gold/20 border border-gold/40 grid place-items-center text-gold-deep shrink-0">
                      <Megaphone className="size-5" />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-gold-deep block">
                        Banner Location #2 (Top Navbar Ribbon)
                      </span>
                      <h3 className="font-serif text-base sm:text-lg font-bold text-ink leading-tight">
                        Top Header Announcement Bar
                      </h3>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                      settingsForm.announcementActive !== false
                        ? "bg-emerald-500/15 text-emerald-800 border border-emerald-500/30"
                        : "bg-zinc-500/15 text-zinc-600 border border-zinc-500/30"
                    }`}
                  >
                    {settingsForm.announcementActive !== false ? "● LIVE" : "○ HIDDEN"}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  The thin horizontal ticker bar pinned at the <strong>very top of the navigation bar</strong> across every page for short promo codes & free shipping alerts.
                </p>
                <div className="flex items-center justify-between pt-1 border-t border-border/50 text-[11px] font-bold text-gold-deep">
                  <span>
                    {announcementItemsList.filter((i) => i.isEnabled !== false).length} Active Ticker Messages
                  </span>
                  <span>{activeBannerSubTab === "top-bar" ? "Editing Now →" : "Click to Customize →"}</span>
                </div>
              </button>
            </div>

            {/* ===================================================================== */}
            {/* SUB-TAB 1: MAIN STOREFRONT PROMOTIONAL BANNER STUDIO                  */}
            {/* ===================================================================== */}
            {activeBannerSubTab === "main-banner" && (
              <div className="rounded-3xl border border-gold/40 bg-card p-6 sm:p-8 shadow-sm space-y-8">
                {/* Master Status Bar & 1-Click Activate / Hide Button */}
                <div
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl border-2 transition-all ${
                    settingsForm.heroBannerActive !== false
                      ? "border-emerald-500/40 bg-emerald-500/5"
                      : "border-amber-500/40 bg-amber-500/5"
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <div
                      className={`size-4 rounded-full shrink-0 ${
                        settingsForm.heroBannerActive !== false ? "bg-emerald-500 animate-pulse" : "bg-amber-500"
                      }`}
                    />
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-ink">
                          Main Storefront Promotional Banner Status
                        </h3>
                        <span
                          className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                            settingsForm.heroBannerActive !== false
                              ? "bg-emerald-500/20 text-emerald-800"
                              : "bg-amber-500/20 text-amber-900"
                          }`}
                        >
                          {settingsForm.heroBannerActive !== false ? "LIVE ON WEBSITE" : "CURRENTLY HIDDEN"}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {settingsForm.heroBannerActive !== false
                          ? "Your banner is active and visible to customers on your selected pages."
                          : "Your banner is currently hidden. Click the green button on the right to activate it immediately."}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleHeroBannerActive(!(settingsForm.heroBannerActive !== false))}
                    className={`px-5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer shrink-0 border ${
                      settingsForm.heroBannerActive !== false
                        ? "border-destructive/30 text-destructive bg-destructive/5 hover:bg-destructive hover:text-white"
                        : "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700"
                    }`}
                  >
                    {settingsForm.heroBannerActive !== false ? (
                      <>
                        <EyeOff className="size-4" />
                        <span>Hide Banner from Website</span>
                      </>
                    ) : (
                      <>
                        <Eye className="size-4" />
                        <span>Activate Banner on Website Now</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Live Storefront Preview Box */}
                <div className="space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full bg-gold animate-pulse" />
                      <p className="text-xs uppercase tracking-wider text-gold-deep font-bold">
                        Live Real-Time Website Preview (Updates Instantly As You Customize Below)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBannerPreviewKey((k) => k + 1)}
                      className="px-3 py-1 rounded-full border border-gold/40 bg-pearl hover:bg-gold hover:text-ink text-gold-deep text-[11px] font-semibold flex items-center gap-1.5 transition-all self-start sm:self-auto cursor-pointer"
                    >
                      <RotateCcw className="size-3" />
                      <span>Replay Animation</span>
                    </button>
                  </div>
                  <div className="p-3 sm:p-5 rounded-2xl bg-[#f3ece0] border-2 border-gold/40 overflow-hidden shadow-inner">
                    <PromotionalBanner
                      key={bannerPreviewKey}
                      previewSettings={settingsForm}
                      forceVisible={true}
                    />
                  </div>
                </div>

                {/* STEP 1: CHOOSE BANNER DISPLAY MODE */}
                <div className="space-y-3 pt-2 border-t border-border">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-widest text-gold-deep">
                      Step 1 of 4 · Choose Banner Display Style
                    </span>
                    <h3 className="font-serif text-lg font-bold text-ink">
                      How Do You Want Your Banner to Display?
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {[
                      {
                        id: "image",
                        title: "🖼️ Picture Banner Only",
                        badge: "Best for Uploaded Designs",
                        desc: "Shows your uploaded banner picture cleanly across the page with no extra text covering your design.",
                      },
                      {
                        id: "overlay",
                        title: "🎨 Picture + Text & Button Overlay",
                        badge: "Background + Headline",
                        desc: "Displays your uploaded picture as a background with a customizable headline, promo code & button on top.",
                      },
                      {
                        id: "slides",
                        title: "🎠 Luxury Offer Card / Carousel",
                        badge: "Multi-Slide Deck",
                        desc: "Displays styled text & offer cards or multiple rotating promotional slides.",
                      },
                    ].map((modeOption) => {
                      const currentMode =
                        settingsForm.heroBannerDisplayMode === "auto" || !settingsForm.heroBannerDisplayMode
                          ? hasCustomHeroBannerGraphic(settingsForm.heroBannerImage)
                            ? "image"
                            : "slides"
                          : settingsForm.heroBannerDisplayMode;
                      const isSelected = currentMode === modeOption.id;

                      return (
                        <button
                          key={modeOption.id}
                          type="button"
                          onClick={() => {
                            setSettingsForm({
                              ...settingsForm,
                              heroBannerDisplayMode: modeOption.id as any,
                              heroBannerActive: true,
                            });
                            setBannerPreviewKey((k) => k + 1);
                          }}
                          className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                            isSelected
                              ? "border-gold bg-gold/10 shadow-sm"
                              : "border-border bg-background hover:border-gold/50"
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="font-bold text-xs sm:text-sm text-ink">{modeOption.title}</span>
                              {isSelected && (
                                <span className="size-5 rounded-full bg-gold text-ink grid place-items-center text-[10px] font-bold shrink-0">
                                  ✓
                                </span>
                              )}
                            </div>
                            <span className="inline-block px-2 py-0.5 rounded-full bg-gold/20 text-gold-deep text-[9px] font-bold uppercase tracking-wider mb-1.5">
                              {modeOption.badge}
                            </span>
                            <p className="text-[11px] text-muted-foreground leading-relaxed">
                              {modeOption.desc}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* STEP 2: UPLOAD BANNER PICTURE & CLICK LINK */}
                <div className="space-y-4 pt-4 border-t border-border">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-widest text-gold-deep">
                        Step 2 of 4 · Upload Banner Graphic & Destination Link
                      </span>
                      <h3 className="font-serif text-lg font-bold text-ink flex items-center gap-2">
                        <ImageIcon className="size-4 text-gold-deep" />
                        <span>Your Banner Picture (Auto-Saves to Database on Upload)</span>
                      </h3>
                    </div>

                    {hasCustomHeroBannerGraphic(settingsForm.heroBannerImage) && (
                      <button
                        type="button"
                        onClick={async () => {
                          const updated = {
                            ...settingsForm,
                            heroBannerImage: "",
                            heroBannerDisplayMode: "slides" as const,
                          };
                          setSettingsForm(updated);
                          setBannerPreviewKey((k) => k + 1);
                          const toastId = toast.loading("Removing banner picture from database...");
                          const res = await updateSettings(updated);
                          if (!res.success) {
                            toast.error(res.error || "Could not remove banner picture from database.", { id: toastId });
                            return;
                          }
                          await refreshDataFromServer(true);
                          toast.success("Your changes are saved! Custom banner picture removed.", { id: toastId });
                        }}
                        className="px-3 py-1.5 rounded-xl border border-destructive/30 text-destructive hover:bg-destructive/10 text-xs font-semibold flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
                      >
                        <Trash2 className="size-3.5" />
                        <span>Remove Uploaded Picture</span>
                      </button>
                    )}
                  </div>

                  <div className="p-4 sm:p-5 rounded-2xl border border-gold/40 bg-background space-y-4">
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      <label className="px-5 py-3 rounded-xl bg-gold hover:bg-gold-light text-ink text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer shrink-0 transition-all shadow-xs">
                        <Upload className="size-4" />
                        <span>Upload Banner Picture from Device</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            try {
                              const dataUrl = await compressImageFile(file, 1800, 700, 0.9);
                              await handleUploadHeroBannerImage(dataUrl);
                            } catch {
                              toast.error("Failed to process banner picture.");
                            }
                          }}
                        />
                      </label>

                      <input
                        type="text"
                        value={
                          settingsForm.heroBannerImage === "/product-box.jpg"
                            ? ""
                            : settingsForm.heroBannerImage || ""
                        }
                        onChange={(e) => {
                          setSettingsForm({
                            ...settingsForm,
                            heroBannerImage: e.target.value,
                            heroBannerActive: true,
                          });
                          setBannerPreviewKey((k) => k + 1);
                        }}
                        placeholder="Or paste a direct image URL (https://...) or data:image/..."
                        className="flex-1 px-4 py-3 rounded-xl border border-border bg-card text-xs font-mono text-ink focus:border-gold focus:outline-none"
                      />
                    </div>

                    {hasCustomHeroBannerGraphic(settingsForm.heroBannerImage) ? (
                      <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={settingsForm.heroBannerImage}
                            alt="Uploaded Banner Thumbnail"
                            className="h-14 w-28 sm:w-36 rounded-lg object-cover border border-gold/50 bg-[#16120b] shrink-0"
                          />
                          <div>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-800 text-[10px] font-bold uppercase">
                              <CheckCircle2 className="size-3" />
                              Picture Stored in Database
                            </span>
                            <p className="text-xs text-ink font-semibold mt-1">
                              Your custom banner picture is loaded and ready.
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              Tip: Use <strong>"Full Picture Auto-Fit (No Cropping)"</strong> in Step 3 below so your whole graphic shows cleanly.
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-muted-foreground">
                        Recommended size: <strong>1200×250 px</strong> to <strong>1600×400 px</strong> (WebP, PNG, or JPG). Any aspect ratio works when <em>Full Picture Auto-Fit</em> is selected!
                      </p>
                    )}

                    {/* Click Destination URL & Quick Presets */}
                    <div className="pt-3 border-t border-border/60 space-y-2">
                      <label className="block text-xs font-bold text-ink">
                        Where Should Clicking the Banner Take Customers?
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <input
                          type="text"
                          value={settingsForm.heroBannerLink || "/shop"}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, heroBannerLink: e.target.value })
                          }
                          placeholder="/shop, /attars, /perfumes, /watches, or https://..."
                          className="flex-1 px-3.5 py-2 rounded-xl border border-border bg-card text-xs font-mono text-ink focus:border-gold focus:outline-none"
                        />
                        <div className="flex flex-wrap items-center gap-1.5">
                          {[
                            { label: "All Products", url: "/shop" },
                            { label: "Pure Attars", url: "/attars" },
                            { label: "Perfumes", url: "/perfumes" },
                            { label: "Watches", url: "/watches" },
                          ].map((preset) => (
                            <button
                              key={preset.url}
                              type="button"
                              onClick={() =>
                                setSettingsForm({ ...settingsForm, heroBannerLink: preset.url })
                              }
                              className={`px-3 py-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                                (settingsForm.heroBannerLink || "/shop") === preset.url
                                  ? "border-gold bg-gold text-ink"
                                  : "border-border bg-pearl/60 text-ink hover:border-gold"
                              }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* STEP 3: RICH VISUAL CUSTOMIZATION OPTIONS (SIZE, FIT, FRAME, PAGES) */}
                <div className="space-y-5 pt-4 border-t border-border">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-widest text-gold-deep">
                      Step 3 of 4 · Customize Size, Fit, Borders & Page Placement
                    </span>
                    <h3 className="font-serif text-lg font-bold text-ink flex items-center gap-2">
                      <Sliders className="size-4 text-gold-deep" />
                      <span>Banner Appearance & Page Visibility Controls</span>
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {/* 1. Banner Height / Aspect Ratio */}
                    <div className="p-4 rounded-2xl border border-border bg-background space-y-1.5">
                      <label className="block text-xs font-bold text-ink">
                        1. Banner Height & Proportions
                      </label>
                      <select
                        value={settingsForm.heroBannerHeight || "auto"}
                        onChange={(e) => {
                          setSettingsForm({
                            ...settingsForm,
                            heroBannerHeight: e.target.value as any,
                          });
                          setBannerPreviewKey((k) => k + 1);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl border border-border bg-card text-xs font-semibold text-ink focus:border-gold focus:outline-none cursor-pointer"
                      >
                        <option value="auto">📐 Full Picture Auto-Fit (No Cropping)</option>
                        <option value="slim">📏 Slim Ribbon (140px High)</option>
                        <option value="medium">🖼️ Medium Banner (220px High)</option>
                        <option value="tall">🏛️ Tall Showcase (320px High)</option>
                        <option value="hero">👑 Grand Hero Size (420px High)</option>
                      </select>
                      <p className="text-[10px] text-muted-foreground">
                        Choose "Full Picture Auto-Fit" to display your entire uploaded image without top/bottom cropping.
                      </p>
                    </div>

                    {/* 2. Image Fit Mode */}
                    <div className="p-4 rounded-2xl border border-border bg-background space-y-1.5">
                      <label className="block text-xs font-bold text-ink">
                        2. Image Scaling Mode
                      </label>
                      <select
                        value={settingsForm.heroBannerImageFit || "cover"}
                        onChange={(e) => {
                          setSettingsForm({
                            ...settingsForm,
                            heroBannerImageFit: e.target.value as any,
                          });
                          setBannerPreviewKey((k) => k + 1);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl border border-border bg-card text-xs font-semibold text-ink focus:border-gold focus:outline-none cursor-pointer"
                      >
                        <option value="cover">🖼️ Cover (Fills Frame Edge-to-Edge)</option>
                        <option value="contain">🔍 Contain (Fit Entire Picture Inside Frame)</option>
                        <option value="fill">↔️ Stretch to Exact Box Dimensions</option>
                      </select>
                      <p className="text-[10px] text-muted-foreground">
                        Controls how your uploaded picture scales inside fixed-height frames.
                      </p>
                    </div>

                    {/* 3. Corner Rounding */}
                    <div className="p-4 rounded-2xl border border-border bg-background space-y-1.5">
                      <label className="block text-xs font-bold text-ink">
                        3. Corner Style
                      </label>
                      <select
                        value={settingsForm.heroBannerBorderRadius || "rounded"}
                        onChange={(e) => {
                          setSettingsForm({
                            ...settingsForm,
                            heroBannerBorderRadius: e.target.value as any,
                          });
                          setBannerPreviewKey((k) => k + 1);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl border border-border bg-card text-xs font-semibold text-ink focus:border-gold focus:outline-none cursor-pointer"
                      >
                        <option value="rounded">✨ Luxury Rounded Corners (Default)</option>
                        <option value="pill">💊 Soft Extra-Rounded</option>
                        <option value="none">⬛ Sharp Edge-to-Edge Corners</option>
                      </select>
                      <p className="text-[10px] text-muted-foreground">
                        Adjusts the outer corner curve of the banner frame.
                      </p>
                    </div>

                    {/* 4. Border & Glow Style */}
                    <div className="p-4 rounded-2xl border border-border bg-background space-y-1.5">
                      <label className="block text-xs font-bold text-ink">
                        4. Frame & Border Effect
                      </label>
                      <select
                        value={settingsForm.heroBannerBorderStyle || "gold"}
                        onChange={(e) => {
                          setSettingsForm({
                            ...settingsForm,
                            heroBannerBorderStyle: e.target.value as any,
                          });
                          setBannerPreviewKey((k) => k + 1);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl border border-border bg-card text-xs font-semibold text-ink focus:border-gold focus:outline-none cursor-pointer"
                      >
                        <option value="gold">🥇 Classic Metallic Gold Border</option>
                        <option value="glow">🌟 Illuminated Golden Aura Glow</option>
                        <option value="minimal">🪶 Minimal Subtle Border</option>
                        <option value="none">🚫 No Border (Frameless)</option>
                      </select>
                      <p className="text-[10px] text-muted-foreground">
                        Adds a royal gold trim or glowing aura around your banner.
                      </p>
                    </div>

                    {/* 5. Color Theme (for Overlay / Text Cards) */}
                    <div className="p-4 rounded-2xl border border-border bg-background space-y-1.5">
                      <label className="block text-xs font-bold text-ink">
                        5. Luxury Color Theme
                      </label>
                      <select
                        value={settingsForm.heroBannerTheme || "obsidian-gold"}
                        onChange={(e) => {
                          setSettingsForm({
                            ...settingsForm,
                            heroBannerTheme: e.target.value as any,
                          });
                          setBannerPreviewKey((k) => k + 1);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl border border-border bg-card text-xs font-semibold text-ink focus:border-gold focus:outline-none cursor-pointer"
                      >
                        <option value="obsidian-gold">🖤 Obsidian Espresso & Gold</option>
                        <option value="emerald-royal">💚 Royal Emerald & Gold</option>
                        <option value="crimson-velvet">❤️ Crimson Velvet & Gold</option>
                        <option value="midnight-noir">🌑 Midnight Noir & Platinum</option>
                        <option value="pearl-light">🤍 Champagne Pearl & Espresso</option>
                      </select>
                      <p className="text-[10px] text-muted-foreground">
                        Used when displaying Offer Cards or Multi-Slide Carousels.
                      </p>
                    </div>

                    {/* 6. Metallic Gold Shimmer Sweep */}
                    <div className="p-4 rounded-2xl border border-border bg-background flex flex-col justify-between">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-bold text-ink flex items-center gap-1.5">
                          <Sparkles className="size-3.5 text-gold" />
                          <span>6. Gold Shimmer Beam</span>
                        </label>
                        <input
                          type="checkbox"
                          checked={settingsForm.heroBannerShimmer ?? true}
                          onChange={(e) => {
                            setSettingsForm({
                              ...settingsForm,
                              heroBannerShimmer: e.target.checked,
                            });
                            setBannerPreviewKey((k) => k + 1);
                          }}
                          className="size-5 accent-gold cursor-pointer"
                        />
                      </div>
                      <p className="text-[10px] text-muted-foreground mt-1">
                        Sweeps an animated luxury light reflection diagonally across your banner every few seconds.
                      </p>
                    </div>
                  </div>

                  {/* Page Visibility Checkboxes: Choose Exactly Which Pages Show the Banner */}
                  <div className="p-4 sm:p-5 rounded-2xl border border-gold/30 bg-pearl/40 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <div>
                        <h4 className="text-xs font-bold text-ink uppercase tracking-wider">
                          Where Should This Banner Appear on Your Website?
                        </h4>
                        <p className="text-[11px] text-muted-foreground">
                          Check or uncheck individual pages below to control exactly where customers see this banner.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setSettingsForm({
                            ...settingsForm,
                            heroBannerPages: {
                              home: true,
                              shop: true,
                              attars: true,
                              perfumes: true,
                              watches: true,
                              product: true,
                            },
                          })
                        }
                        className="text-[11px] text-gold-deep hover:underline font-bold self-start sm:self-auto cursor-pointer"
                      >
                        Select All Pages
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                      {[
                        { key: "home", label: "Home Page", sub: "Below Hero" },
                        { key: "shop", label: "Shop All", sub: "/shop" },
                        { key: "attars", label: "Pure Attars", sub: "/attars" },
                        { key: "perfumes", label: "Perfumes", sub: "/perfumes" },
                        { key: "watches", label: "Watches", sub: "/watches" },
                        { key: "product", label: "Product Pages", sub: "/product/..." },
                      ].map((p) => {
                        const pagesConfig = settingsForm.heroBannerPages || {
                          home: true,
                          shop: true,
                          attars: true,
                          perfumes: true,
                          watches: true,
                          product: true,
                        };
                        const isChecked = (pagesConfig as any)[p.key] !== false;

                        return (
                          <label
                            key={p.key}
                            className={`p-3 rounded-xl border text-xs cursor-pointer transition-all flex items-start gap-2.5 select-none ${
                              isChecked
                                ? "border-emerald-500/40 bg-emerald-500/10 text-ink font-bold"
                                : "border-border bg-card text-muted-foreground"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                setSettingsForm({
                                  ...settingsForm,
                                  heroBannerPages: {
                                    ...pagesConfig,
                                    [p.key]: e.target.checked,
                                  },
                                });
                              }}
                              className="size-4 accent-gold mt-0.5 cursor-pointer"
                            />
                            <div className="min-w-0">
                              <span className="block truncate leading-tight">{p.label}</span>
                              <span className="block text-[10px] text-muted-foreground font-normal">
                                {p.sub}
                              </span>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* STEP 4: OVERLAY TEXT, BUTTONS & MULTI-SLIDE CAROUSEL EDITOR */}
                <div className="space-y-5 pt-4 border-t border-border">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-widest text-gold-deep">
                        Step 4 of 4 · Text Overlay, Animation & Carousel Slides
                      </span>
                      <h3 className="font-serif text-lg font-bold text-ink">
                        Banner Text, Promo Code & Carousel Slides
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {settingsForm.heroBannerDisplayMode === "image" ||
                        ((!settingsForm.heroBannerDisplayMode ||
                          settingsForm.heroBannerDisplayMode === "auto") &&
                          hasCustomHeroBannerGraphic(settingsForm.heroBannerImage))
                          ? "Note: You are currently in 'Picture Banner Only' mode, so your uploaded graphic displays cleanly without extra overlay text. Switch to 'Picture + Text Overlay' or 'Carousel' in Step 1 if you want text on top."
                          : "Customize the headline, promo code, button text, alignment, and slides displayed on your banner."}
                      </p>
                    </div>
                  </div>

                  {/* Text Overlay & Primary Offer Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 p-4 sm:p-5 rounded-2xl border border-border bg-background">
                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                        Top Pill / Badge Tag
                      </label>
                      <input
                        type="text"
                        value={settingsForm.heroBannerTag || ""}
                        onChange={(e) => {
                          setSettingsForm({ ...settingsForm, heroBannerTag: e.target.value });
                          setBannerPreviewKey((k) => k + 1);
                        }}
                        placeholder="e.g. Maison Exclusive · Limited Release"
                        className="w-full px-3.5 py-2 rounded-xl border border-border bg-card text-xs text-ink focus:border-gold focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                        Promo Code Badge (Optional)
                      </label>
                      <input
                        type="text"
                        value={settingsForm.heroBannerCode ?? "LUXE15"}
                        onChange={(e) => {
                          setSettingsForm({
                            ...settingsForm,
                            heroBannerCode: e.target.value.toUpperCase(),
                          });
                          setBannerPreviewKey((k) => k + 1);
                        }}
                        placeholder="e.g. LUXE15 or FREEDELIVERY"
                        className="w-full px-3.5 py-2 rounded-xl border border-border bg-card text-xs font-mono font-bold text-ink uppercase focus:border-gold focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                        Action Button Label
                      </label>
                      <input
                        type="text"
                        value={settingsForm.heroBannerButtonText || ""}
                        onChange={(e) => {
                          setSettingsForm({
                            ...settingsForm,
                            heroBannerButtonText: e.target.value,
                          });
                          setBannerPreviewKey((k) => k + 1);
                        }}
                        placeholder="e.g. Shop Collection →"
                        className="w-full px-3.5 py-2 rounded-xl border border-border bg-card text-xs text-ink focus:border-gold focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2 lg:col-span-3">
                      <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                        Main Headline
                      </label>
                      <input
                        type="text"
                        value={settingsForm.heroBannerTitle || ""}
                        onChange={(e) => {
                          setSettingsForm({ ...settingsForm, heroBannerTitle: e.target.value });
                          setBannerPreviewKey((k) => k + 1);
                        }}
                        placeholder="e.g. Free Delivery on Orders Above Rs. 3,000"
                        className="w-full px-3.5 py-2 rounded-xl border border-border bg-card text-xs font-semibold text-ink focus:border-gold focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2 lg:col-span-3">
                      <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                        Subtitle / Offer Details
                      </label>
                      <input
                        type="text"
                        value={settingsForm.heroBannerSubtitle || ""}
                        onChange={(e) => {
                          setSettingsForm({ ...settingsForm, heroBannerSubtitle: e.target.value });
                          setBannerPreviewKey((k) => k + 1);
                        }}
                        placeholder="e.g. Discover Your Signature Scent — 100% Pure Alcohol-Free Attars & Extrait Parfums"
                        className="w-full px-3.5 py-2 rounded-xl border border-border bg-card text-xs text-ink focus:border-gold focus:outline-none"
                      />
                    </div>

                    {/* Text Alignment */}
                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                        Text Alignment
                      </label>
                      <select
                        value={settingsForm.heroBannerTextAlign || "left"}
                        onChange={(e) => {
                          setSettingsForm({
                            ...settingsForm,
                            heroBannerTextAlign: e.target.value as any,
                          });
                          setBannerPreviewKey((k) => k + 1);
                        }}
                        className="w-full px-3.5 py-2 rounded-xl border border-border bg-card text-xs text-ink focus:border-gold focus:outline-none cursor-pointer"
                      >
                        <option value="left">⬅️ Left Aligned (Classic)</option>
                        <option value="center">↔️ Center Aligned (Editorial)</option>
                        <option value="right">➡️ Right Aligned</option>
                      </select>
                    </div>

                    {/* Overlay Darkness Slider (For Picture + Overlay Mode) */}
                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                        Overlay Background Tint ({settingsForm.heroBannerOverlayOpacity ?? 50}%)
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={85}
                        step={5}
                        value={settingsForm.heroBannerOverlayOpacity ?? 50}
                        onChange={(e) => {
                          setSettingsForm({
                            ...settingsForm,
                            heroBannerOverlayOpacity: Number(e.target.value),
                          });
                        }}
                        className="w-full accent-gold cursor-pointer mt-2"
                      />
                    </div>

                    {/* Transition Animation */}
                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                        Animation & Transition Effect
                      </label>
                      <select
                        value={settingsForm.heroBannerTransitionEffect || "slide"}
                        onChange={(e) => {
                          setSettingsForm({
                            ...settingsForm,
                            heroBannerTransitionEffect: e.target.value as any,
                          });
                          setBannerPreviewKey((k) => k + 1);
                        }}
                        className="w-full px-3.5 py-2 rounded-xl border border-border bg-card text-xs text-ink focus:border-gold focus:outline-none cursor-pointer"
                      >
                        <option value="slide">➡️ Smooth Horizontal Slide</option>
                        <option value="marquee">♾️ Continuous Marquee Ticker Ribbon</option>
                        <option value="fade">✨ Opulent Crossfade Dissolve</option>
                        <option value="zoom">🔍 Modern Scale Zoom</option>
                        <option value="flip">💎 3D Perspective Flip</option>
                      </select>
                    </div>
                  </div>

                  {/* Multi-Slide Carousel Deck (Only expanded when Mode is "slides" or user wants multiple slides) */}
                  {settingsForm.heroBannerDisplayMode === "slides" && (
                    <div className="space-y-4 pt-4 border-t border-border">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-serif text-base font-bold text-ink">
                              Multi-Slide Carousel Deck ({promotionalSlidesList.length} Slides)
                            </h4>
                            <span className="px-2 py-0.5 rounded-full bg-gold/20 text-gold-deep text-[10px] font-bold">
                              {promotionalSlidesList.filter((s) => s.isEnabled !== false).length} Active
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Add or edit multiple rotating slides for your carousel.
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <select
                            value={settingsForm.heroBannerTransitionSpeed ?? 4500}
                            onChange={(e) => {
                              setSettingsForm({
                                ...settingsForm,
                                heroBannerTransitionSpeed: parseInt(e.target.value, 10),
                              });
                              setBannerPreviewKey((k) => k + 1);
                            }}
                            className="px-3 py-2 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none cursor-pointer"
                          >
                            <option value="2500">⚡ 2.5s Speed</option>
                            <option value="3500">🏎️ 3.5s Speed</option>
                            <option value="4500">✨ 4.5s Speed</option>
                            <option value="6000">⏳ 6.0s Speed</option>
                            <option value="0">🛑 Paused</option>
                          </select>

                          <button
                            type="button"
                            onClick={handleAddPromotionalSlide}
                            className="px-3.5 py-2 rounded-xl bg-gold text-ink font-bold text-xs flex items-center gap-1.5 hover:bg-gold-light transition-colors shadow-xs cursor-pointer"
                          >
                            <Plus className="size-3.5" />
                            <span>Add Slide</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleResetPromotionalSlides}
                            className="px-3 py-2 rounded-xl border border-border bg-background hover:bg-pearl text-muted-foreground hover:text-ink text-xs transition-colors cursor-pointer"
                            title="Restore 4 Default Maison Slides"
                          >
                            <RotateCcw className="size-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-3">
                        {promotionalSlidesList.map((slide, sIndex) => {
                          const isEditing = editingSlideIndex === sIndex;
                          const isEnabled = slide.isEnabled !== false;

                          return (
                            <div
                              key={slide.id || sIndex}
                              className={`rounded-2xl border transition-all ${
                                isEnabled
                                  ? "border-gold/40 bg-card shadow-xs"
                                  : "border-border/60 bg-muted/30 opacity-75"
                              } overflow-hidden`}
                            >
                              <div className="p-4 flex items-center justify-between gap-3 bg-pearl/40">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="size-6 rounded-full bg-gold/20 text-gold-deep text-xs font-bold flex items-center justify-center shrink-0">
                                    #{sIndex + 1}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                          isEnabled
                                            ? "bg-emerald-500/15 text-emerald-800 border border-emerald-500/30"
                                            : "bg-zinc-500/15 text-zinc-600 border border-zinc-500/30"
                                        }`}
                                      >
                                        {isEnabled ? "Active" : "Hidden"}
                                      </span>
                                      <span className="text-xs font-bold text-ink truncate max-w-[240px] sm:max-w-md">
                                        {slide.title || "Untitled Slide"}
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdatePromotionalSlide(sIndex, { isEnabled: !isEnabled })
                                    }
                                    className="p-2 rounded-lg border border-border text-ink hover:bg-pearl transition-colors cursor-pointer"
                                  >
                                    {isEnabled ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingSlideIndex(isEditing ? null : sIndex)}
                                    className="px-3 py-1.5 rounded-lg border border-border hover:border-gold bg-card text-xs font-medium flex items-center gap-1 cursor-pointer"
                                  >
                                    <Edit3 className="size-3.5" />
                                    <span>{isEditing ? "Close" : "Edit"}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRemovePromotionalSlide(sIndex)}
                                    className="p-2 rounded-lg border border-destructive/30 text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="size-3.5" />
                                  </button>
                                </div>
                              </div>

                              {isEditing && (
                                <div className="p-4 border-t border-gold/30 bg-background grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <div>
                                    <label className="block text-[11px] uppercase font-bold mb-1">Tagline</label>
                                    <input
                                      type="text"
                                      value={slide.tag || ""}
                                      onChange={(e) =>
                                        handleUpdatePromotionalSlide(sIndex, { tag: e.target.value })
                                      }
                                      className="w-full px-3 py-2 rounded-xl border border-border bg-card text-xs"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] uppercase font-bold mb-1">Promo Code</label>
                                    <input
                                      type="text"
                                      value={slide.code || ""}
                                      onChange={(e) =>
                                        handleUpdatePromotionalSlide(sIndex, {
                                          code: e.target.value.toUpperCase(),
                                        })
                                      }
                                      className="w-full px-3 py-2 rounded-xl border border-border bg-card text-xs font-mono font-bold"
                                    />
                                  </div>
                                  <div className="sm:col-span-2">
                                    <label className="block text-[11px] uppercase font-bold mb-1">Headline</label>
                                    <input
                                      type="text"
                                      value={slide.title || ""}
                                      onChange={(e) =>
                                        handleUpdatePromotionalSlide(sIndex, { title: e.target.value })
                                      }
                                      className="w-full px-3 py-2 rounded-xl border border-border bg-card text-xs font-semibold"
                                    />
                                  </div>
                                  <div className="sm:col-span-2">
                                    <label className="block text-[11px] uppercase font-bold mb-1">Subtitle</label>
                                    <input
                                      type="text"
                                      value={slide.subtitle || ""}
                                      onChange={(e) =>
                                        handleUpdatePromotionalSlide(sIndex, { subtitle: e.target.value })
                                      }
                                      className="w-full px-3 py-2 rounded-xl border border-border bg-card text-xs"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] uppercase font-bold mb-1">Button Text</label>
                                    <input
                                      type="text"
                                      value={slide.buttonText || ""}
                                      onChange={(e) =>
                                        handleUpdatePromotionalSlide(sIndex, { buttonText: e.target.value })
                                      }
                                      className="w-full px-3 py-2 rounded-xl border border-border bg-card text-xs"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] uppercase font-bold mb-1">Link URL</label>
                                    <input
                                      type="text"
                                      value={slide.linkUrl || ""}
                                      onChange={(e) =>
                                        handleUpdatePromotionalSlide(sIndex, { linkUrl: e.target.value })
                                      }
                                      className="w-full px-3 py-2 rounded-xl border border-border bg-card text-xs font-mono"
                                    />
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Bottom Save Button */}
                <div className="pt-4 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-muted-foreground">
                    Click Save to publish all Main Promotional Banner customizations to Supabase and your live website.
                  </p>
                  <button
                    type="button"
                    disabled={isSavingSettings}
                    onClick={handleSaveSettings}
                    className="btn-gold btn-gold-hover px-7 py-3 rounded-full text-xs uppercase tracking-widest font-bold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer shadow-sm"
                  >
                    <Check className="size-4" />
                    <span>{isSavingSettings ? "Saving to Database..." : "Save Main Banner to Website"}</span>
                  </button>
                </div>
              </div>
            )}

            {/* ===================================================================== */}
            {/* SUB-TAB 2: TOP HEADER ANNOUNCEMENT BAR STUDIO                         */}
            {/* ===================================================================== */}
            {activeBannerSubTab === "top-bar" && (
              <div className="rounded-3xl border border-gold/40 bg-card p-6 sm:p-8 shadow-sm space-y-6">
                {/* Master Status & Toggle */}
                <div
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl border-2 transition-all ${
                    settingsForm.announcementActive !== false
                      ? "border-emerald-500/40 bg-emerald-500/5"
                      : "border-amber-500/40 bg-amber-500/5"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`size-4 rounded-full shrink-0 ${
                        settingsForm.announcementActive !== false
                          ? "bg-emerald-500 animate-pulse"
                          : "bg-amber-500"
                      }`}
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-ink">Top Header Announcement Bar Status</p>
                        <span
                          className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                            settingsForm.announcementActive !== false
                              ? "bg-emerald-500/20 text-emerald-800"
                              : "bg-amber-500/20 text-amber-900"
                          }`}
                        >
                          {settingsForm.announcementActive !== false ? "LIVE ON WEBSITE" : "HIDDEN"}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Pinned at the very top of the navigation bar across all pages.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleToggleAnnouncementActive(!settingsForm.announcementActive)}
                      className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer border ${
                        settingsForm.announcementActive
                          ? "border-destructive/30 text-destructive bg-destructive/5 hover:bg-destructive hover:text-white"
                          : "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700"
                      }`}
                    >
                      {settingsForm.announcementActive ? (
                        <>
                          <EyeOff className="size-3.5" />
                          <span>Hide Top Bar</span>
                        </>
                      ) : (
                        <>
                          <Check className="size-3.5" />
                          <span>Activate Top Bar</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleAddAnnouncementItem}
                      className="px-4 py-2.5 rounded-xl bg-gold text-ink font-bold text-xs flex items-center gap-1.5 hover:bg-gold-light transition-colors shadow-xs cursor-pointer"
                    >
                      <Plus className="size-3.5" />
                      <span>Add Message</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleResetAnnouncementItems}
                      className="px-3 py-2.5 rounded-xl border border-border bg-background hover:bg-pearl text-muted-foreground hover:text-ink text-xs transition-colors cursor-pointer"
                      title="Restore Default Ticker Messages"
                    >
                      <RotateCcw className="size-3.5" />
                    </button>
                  </div>
                </div>

                {/* Top Bar Style Customizations (Theme, Speed, Dismissible, Background Texture) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-4 rounded-2xl border border-border bg-background space-y-1.5">
                    <label className="block text-xs font-bold text-ink">1. Top Bar Color Theme</label>
                    <select
                      value={settingsForm.announcementTheme || "obsidian-gold"}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          announcementTheme: e.target.value as any,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-border bg-card text-xs font-semibold text-ink focus:border-gold focus:outline-none cursor-pointer"
                    >
                      <option value="obsidian-gold">🖤 Obsidian Espresso & Gold</option>
                      <option value="gold-solid">🥇 Solid Metallic Gold Ribbon</option>
                      <option value="emerald-royal">💚 Royal Emerald & Gold</option>
                      <option value="crimson-velvet">❤️ Crimson Velvet & Gold</option>
                    </select>
                  </div>

                  <div className="p-4 rounded-2xl border border-border bg-background space-y-1.5">
                    <label className="block text-xs font-bold text-ink">2. Message Rotation Speed</label>
                    <select
                      value={settingsForm.announcementSpeed ?? 5000}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          announcementSpeed: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-border bg-card text-xs font-semibold text-ink focus:border-gold focus:outline-none cursor-pointer"
                    >
                      <option value={3000}>⚡ 3 Seconds (Fast)</option>
                      <option value={5000}>✨ 5 Seconds (Standard)</option>
                      <option value={8000}>⏳ 8 Seconds (Relaxed)</option>
                      <option value={0}>🛑 Static (Show First Message Only)</option>
                    </select>
                  </div>

                  <div className="p-4 rounded-2xl border border-border bg-background flex items-center justify-between gap-3">
                    <div>
                      <label className="block text-xs font-bold text-ink">3. Allow Close (✕) Button</label>
                      <p className="text-[10px] text-muted-foreground">
                        Lets visitors dismiss the top ribbon
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settingsForm.announcementDismissible !== false}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          announcementDismissible: e.target.checked,
                        })
                      }
                      className="size-5 accent-gold cursor-pointer"
                    />
                  </div>
                </div>

                {/* Optional Announcement Ribbon Background Texture */}
                <div className="p-4 rounded-2xl border border-border bg-background space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <label className="block text-xs font-bold text-ink flex items-center gap-1.5">
                        <ImageIcon className="size-3.5 text-gold" />
                        <span>Top Bar Background Texture Image (Optional)</span>
                      </label>
                      <p className="text-[11px] text-muted-foreground">
                        Upload a wide texture (1920×80 px) to span behind the top announcement bar.
                      </p>
                    </div>
                    {settingsForm.announcementBackgroundImage && (
                      <button
                        type="button"
                        onClick={() =>
                          setSettingsForm({ ...settingsForm, announcementBackgroundImage: "" })
                        }
                        className="text-[11px] text-destructive hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="size-3" />
                        <span>Remove Texture</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <label className="px-4 py-2 rounded-xl border border-dashed border-gold/60 bg-pearl hover:bg-gold/10 text-gold-deep text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer shrink-0 transition-colors">
                      <Upload className="size-4" />
                      <span>Upload Ribbon Texture</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            const dataUrl = await compressImageFile(file, 1920, 120, 0.85);
                            setSettingsForm({
                              ...settingsForm,
                              announcementBackgroundImage: dataUrl,
                            });
                            toast.success("Top bar background image uploaded!");
                          } catch {
                            toast.error("Failed to process background image.");
                          }
                        }}
                      />
                    </label>
                    <input
                      type="text"
                      value={settingsForm.announcementBackgroundImage || ""}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          announcementBackgroundImage: e.target.value,
                        })
                      }
                      placeholder="Or paste direct image URL (https://...)"
                      className="flex-1 px-3.5 py-2 rounded-xl border border-border bg-card text-xs font-mono text-ink focus:border-gold focus:outline-none"
                    />
                  </div>
                </div>

                {/* Live Ticker Messages List */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-ink">
                      Rotating Announcement Messages ({announcementItemsList.length})
                    </h4>
                  </div>

                  {announcementItemsList.length === 0 && (
                    <div className="p-6 text-center rounded-2xl border border-dashed border-border bg-background space-y-2">
                      <p className="text-xs font-bold text-ink">No Announcement Messages</p>
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={handleAddAnnouncementItem}
                          className="px-4 py-2 rounded-xl bg-gold text-ink font-bold text-xs cursor-pointer"
                        >
                          + Add Message
                        </button>
                        <button
                          type="button"
                          onClick={handleResetAnnouncementItems}
                          className="px-4 py-2 rounded-xl border border-border bg-card text-xs font-semibold cursor-pointer"
                        >
                          Restore Defaults
                        </button>
                      </div>
                    </div>
                  )}

                  {announcementItemsList.map((item, tIndex) => {
                    const isEditing = editingTickerIndex === tIndex;
                    const isEnabled = item.isEnabled !== false;

                    return (
                      <div
                        key={item.id || tIndex}
                        className={`rounded-2xl border transition-all ${
                          isEnabled
                            ? "border-gold/40 bg-card shadow-xs"
                            : "border-border/60 bg-muted/30 opacity-75"
                        } overflow-hidden`}
                      >
                        <div className="p-4 flex items-center justify-between gap-3 bg-pearl/40">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="size-6 rounded-full bg-gold/20 text-gold-deep text-xs font-bold flex items-center justify-center shrink-0">
                              #{tIndex + 1}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                isEnabled
                                  ? "bg-emerald-500/15 text-emerald-800"
                                  : "bg-zinc-500/15 text-zinc-600"
                              }`}
                            >
                              {isEnabled ? "Live" : "Hidden"}
                            </span>
                            <span className="text-xs font-bold text-ink truncate">
                              {item.badge}: {item.text}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateAnnouncementItem(tIndex, { isEnabled: !isEnabled })
                              }
                              className="p-2 rounded-lg border border-border hover:bg-pearl cursor-pointer"
                            >
                              {isEnabled ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingTickerIndex(isEditing ? null : tIndex)}
                              className="px-3 py-1.5 rounded-lg border border-border hover:border-gold text-xs font-medium flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="size-3.5" />
                              <span>{isEditing ? "Close" : "Edit"}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveAnnouncementItem(tIndex)}
                              className="p-2 rounded-lg border border-destructive/30 text-destructive hover:bg-destructive/10 cursor-pointer"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </div>

                        {isEditing && (
                          <div className="p-4 border-t border-gold/30 bg-background grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] uppercase font-bold mb-1">Badge Label</label>
                              <input
                                type="text"
                                value={item.badge || ""}
                                onChange={(e) =>
                                  handleUpdateAnnouncementItem(tIndex, { badge: e.target.value })
                                }
                                className="w-full px-3 py-2 rounded-xl border border-border bg-card text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] uppercase font-bold mb-1">Promo Code</label>
                              <input
                                type="text"
                                value={item.code || ""}
                                onChange={(e) =>
                                  handleUpdateAnnouncementItem(tIndex, { code: e.target.value })
                                }
                                className="w-full px-3 py-2 rounded-xl border border-border bg-card text-xs font-mono font-bold"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] uppercase font-bold mb-1">
                                Announcement Message Text
                              </label>
                              <input
                                type="text"
                                value={item.text || ""}
                                onChange={(e) =>
                                  handleUpdateAnnouncementItem(tIndex, { text: e.target.value })
                                }
                                className="w-full px-3 py-2 rounded-xl border border-border bg-card text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] uppercase font-bold mb-1">Link Label</label>
                              <input
                                type="text"
                                value={item.linkText || ""}
                                onChange={(e) =>
                                  handleUpdateAnnouncementItem(tIndex, { linkText: e.target.value })
                                }
                                className="w-full px-3 py-2 rounded-xl border border-border bg-card text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] uppercase font-bold mb-1">Link URL</label>
                              <input
                                type="text"
                                value={item.linkTo || ""}
                                onChange={(e) =>
                                  handleUpdateAnnouncementItem(tIndex, { linkTo: e.target.value })
                                }
                                className="w-full px-3 py-2 rounded-xl border border-border bg-card text-xs font-mono"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Bottom Save Button */}
                <div className="pt-4 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-muted-foreground">
                    Saves Top Header Announcement Bar settings directly to Supabase.
                  </p>
                  <button
                    type="button"
                    disabled={isSavingSettings}
                    onClick={handleSaveSettings}
                    className="btn-gold btn-gold-hover px-6 py-2.5 rounded-full text-xs uppercase tracking-widest font-bold flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
                  >
                    <Check className="size-4" />
                    <span>{isSavingSettings ? "Saving to Database..." : "Save Top Bar to Website"}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 6: WHATSAPP MARKETING BROADCASTS */}
        {activeTab === "marketing" && (
          <div className="space-y-6">
            {/* Quick Card: Marketing & Conversion Pixels Status */}
            <div className="rounded-3xl border border-indigo-500/30 bg-card p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="size-11 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 grid place-items-center shrink-0">
                  <Activity className="size-5 text-indigo-600" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-serif text-lg text-ink font-bold">Meta Pixel & Google GMP Conversion Tracking</h3>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                      settingsForm.metaPixelEnabled && settingsForm.metaPixelId?.trim()
                        ? "bg-emerald-500/15 text-emerald-800 border border-emerald-500/30"
                        : "bg-zinc-500/10 text-zinc-500 border border-zinc-500/20"
                    }`}>
                      Meta: {settingsForm.metaPixelEnabled && settingsForm.metaPixelId?.trim() ? "Active" : "Off"}
                    </span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                      settingsForm.googleTagEnabled && settingsForm.googleTagId?.trim()
                        ? "bg-emerald-500/15 text-emerald-800 border border-emerald-500/30"
                        : "bg-zinc-500/10 text-zinc-500 border border-zinc-500/20"
                    }`}>
                      Google: {settingsForm.googleTagEnabled && settingsForm.googleTagId?.trim() ? "Active" : "Off"}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Live e-commerce tracking on storefront for PageView, ViewContent, AddToCart, InitiateCheckout & Purchases in PKR.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab("settings")}
                className="px-4 py-2.5 rounded-xl border border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500 hover:text-white text-indigo-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                <SettingsIcon className="size-3.5" />
                <span>Configure Tracking Pixels in Settings →</span>
              </button>
            </div>

            <div>
              <h2 className="font-serif text-2xl text-ink font-bold flex items-center gap-2">
                <MessageCircle className="size-5 text-emerald-600" />
                Pakistani Festival & VIP Marketing Broadcasts
              </h2>
              <p className="text-xs text-muted-foreground mt-1">
                Copy ready-made luxury marketing messages for your WhatsApp Status, Broadcast lists, or Instagram Stories.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {MARKETING_TEMPLATES.map((tmpl, idx) => (
                <div key={idx} className="p-6 rounded-3xl border border-gold/30 bg-card flex flex-col justify-between space-y-4 shadow-sm">
                  <div>
                    <h3 className="font-serif text-lg text-ink font-bold">{tmpl.title}</h3>
                    <div className="p-3.5 mt-3 rounded-2xl bg-pearl text-xs text-muted-foreground font-mono whitespace-pre-line border border-border/80 max-h-56 overflow-y-auto leading-relaxed">
                      {tmpl.text}
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(tmpl.text);
                      toast.success("Broadcast message copied to clipboard!");
                    }}
                    className="w-full py-2.5 rounded-full border border-gold/60 bg-pearl hover:bg-gold hover:text-ink text-xs uppercase tracking-wider font-bold transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Copy className="size-3.5" />
                    Copy Broadcast Text
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 7: SECURITY & STORE SETTINGS */}
        {activeTab === "settings" && (
          <div className="space-y-8">
            {/* Quick Card: Top Announcement Bar Status & Switch */}
            <div className="rounded-3xl border border-gold/40 bg-card p-6 sm:p-7 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="size-11 rounded-2xl bg-gold/15 border border-gold/40 grid place-items-center shrink-0">
                  <Megaphone className="size-5 text-gold-deep" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-serif text-lg text-ink font-bold">Top Header Announcement Bar</h3>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        settingsForm.announcementActive
                          ? "bg-emerald-500/15 text-emerald-800 border border-emerald-500/30"
                          : "bg-zinc-500/15 text-zinc-600 border border-zinc-500/30"
                      }`}
                    >
                      {settingsForm.announcementActive ? "● Live on Store" : "Hidden / Removed"}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Pinned across all pages at the very top of your site with discounts, coupons, and announcements.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleToggleAnnouncementActive(!settingsForm.announcementActive)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer border ${
                    settingsForm.announcementActive
                      ? "border-destructive/30 text-destructive bg-destructive/5 hover:bg-destructive hover:text-white"
                      : "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700"
                  }`}
                >
                  {settingsForm.announcementActive ? (
                    <>
                      <EyeOff className="size-3.5" />
                      <span>Remove / Hide Bar</span>
                    </>
                  ) : (
                    <>
                      <Check className="size-3.5" />
                      <span>Activate Bar on Store</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("banner")}
                  className="px-4 py-2 rounded-xl border border-gold/40 bg-gold/10 hover:bg-gold text-ink text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Edit3 className="size-3.5" />
                  <span>Edit Bar & Offers →</span>
                </button>
              </div>
            </div>

            {/* Card: Flacon & Sample Sizes (ml Options & Display Rules) */}
            <div className="rounded-3xl border border-border/80 bg-card p-6 sm:p-8 space-y-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
                <div className="flex items-center gap-3">
                  <div className="size-10 rounded-full bg-gold/15 border border-gold/40 grid place-items-center shrink-0">
                    <Droplets className="size-5 text-gold-deep" />
                  </div>
                  <div>
                    <h3 className="font-serif text-xl sm:text-2xl text-ink font-bold flex items-center gap-2">
                      Flacon & Sample Sizes (ml Options)
                      <span className="text-xs font-mono font-normal bg-gold/20 text-gold-deep px-2.5 py-0.5 rounded-full border border-gold/30">
                        {flaconSizesList.filter((s) => s.isEnabled).length} Active on Storefront
                      </span>
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Configure volume options (3ml, 6ml, 12ml, 50ml, etc.), custom titles, and pricing multipliers. Unchecked sizes will be completely hidden from customers.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={handleResetFlaconSizes}
                    className="px-3.5 py-2 rounded-full border border-border bg-background text-xs text-muted-foreground hover:text-ink font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="Reset to default 3ml, 6ml, 12ml, 50ml"
                  >
                    <RotateCcw className="size-3.5" />
                    Reset Defaults
                  </button>
                  <button
                    type="button"
                    onClick={handleAddFlaconSize}
                    className="px-4 py-2 rounded-full border border-gold/40 bg-gold/10 text-gold-deep hover:bg-gold/20 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Plus className="size-3.5" />
                    Add Size Option
                  </button>
                  <button
                    type="button"
                    disabled={isSavingSettings}
                    onClick={handleSaveSettings}
                    className="btn-gold btn-gold-hover px-5 py-2 rounded-full text-xs uppercase tracking-wider font-bold flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    <Check className="size-3.5" />
                    <span>{isSavingSettings ? "Saving to Database..." : "Save Sizes to Database"}</span>
                  </button>
                </div>
              </div>

              {/* Sizes Editor Grid */}
              <div className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                  {flaconSizesList.map((size, index) => {
                    return (
                      <div
                        key={size.id || `size-${index}`}
                        className={`rounded-2xl border transition-all p-4 space-y-3 ${
                          size.isEnabled
                            ? "border-gold/40 bg-pearl/40 shadow-xs"
                            : "border-border/60 bg-muted/20 opacity-70"
                        }`}
                      >
                        {/* Header: Visibility switch & Delete */}
                        <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
                          <label className="flex items-center gap-2 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={size.isEnabled}
                              onChange={(e) => handleUpdateFlaconSize(index, { isEnabled: e.target.checked })}
                              className="size-4 accent-gold rounded cursor-pointer"
                            />
                            <span className={`text-xs font-bold ${size.isEnabled ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"}`}>
                              {size.isEnabled ? "Active & Visible" : "Hidden from Store"}
                            </span>
                          </label>

                          <button
                            type="button"
                            onClick={() => handleRemoveFlaconSize(index)}
                            className="text-muted-foreground hover:text-red-500 p-1 rounded-lg transition-colors cursor-pointer"
                            title="Remove this size option"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>

                        {/* Volume/Label & ML */}
                        <div className="space-y-1">
                          <label className="block text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
                            Volume Label (e.g. 3ml, 6ml, 50ml)
                          </label>
                          <input
                            type="text"
                            value={size.label}
                            onChange={(e) => {
                              const val = e.target.value;
                              handleUpdateFlaconSize(index, { label: val, ml: val });
                            }}
                            placeholder="e.g. 6ml"
                            className="w-full px-3 py-1.5 rounded-xl border border-border bg-background text-sm font-bold text-ink focus:border-gold focus:outline-none"
                          />
                        </div>

                        {/* Subtitle / Descriptive Tag */}
                        <div className="space-y-1">
                          <label className="block text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
                            Subtitle / Type Badge
                          </label>
                          <input
                            type="text"
                            value={size.sub || ""}
                            onChange={(e) => handleUpdateFlaconSize(index, { sub: e.target.value })}
                            placeholder="e.g. Standard Attar"
                            className="w-full px-3 py-1.5 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none"
                          />
                        </div>

                        {/* Price Multiplier */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <label className="block text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
                              Price Multiplier
                            </label>
                            <span className="text-[10px] text-muted-foreground font-mono">
                              {size.multiplier ?? 1}x
                            </span>
                          </div>
                          <input
                            type="number"
                            step="0.05"
                            min="0.1"
                            value={size.multiplier ?? 1}
                            onChange={(e) => handleUpdateFlaconSize(index, { multiplier: parseFloat(e.target.value) || 1 })}
                            className="w-full px-3 py-1.5 rounded-xl border border-border bg-background text-xs font-mono text-ink focus:border-gold focus:outline-none"
                          />
                          <p className="text-[10px] text-muted-foreground leading-tight">
                            e.g. 1.0 = base price, 0.55 = 55%, 1.9 = 1.9x
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Customer View Live Preview */}
              <div className="p-4 sm:p-5 rounded-2xl bg-pearl border border-gold/30 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Eye className="size-4 text-gold-deep" />
                    <span className="text-xs uppercase tracking-wider text-ink font-bold">
                      Live Customer Storefront Preview (Product Page)
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    This is exactly how the flacon selector will render to buyers:
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-background border border-border/80 space-y-2">
                  <div className="text-[10px] tracking-widest uppercase font-bold text-muted-foreground">
                    SELECT FLACON & SAMPLE SIZE
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    {flaconSizesList.map((size) => {
                      if (!size.isEnabled) {
                        return (
                          <div
                            key={size.id}
                            className="px-4 py-2 rounded-xl border border-dashed border-border bg-muted/20 text-muted-foreground/60 flex flex-col items-center justify-center opacity-60 text-center"
                            title="This size is currently hidden"
                          >
                            <span className="text-xs font-mono line-through">{size.label}</span>
                            <span className="text-[9px] uppercase tracking-wider text-red-500 font-bold">Hidden</span>
                          </div>
                        );
                      }
                      return (
                        <div
                          key={size.id}
                          className="px-5 py-2.5 rounded-xl border border-gold/60 bg-pearl/80 text-ink shadow-xs flex flex-col items-center justify-center text-center"
                        >
                          <span className="text-sm font-bold font-mono tracking-tight text-ink">{size.label}</span>
                          {size.sub && (
                            <span className="text-[10px] uppercase tracking-wider font-serif text-gold-deep mt-0.5">
                              {size.sub}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-start gap-2 pt-1 text-[11px] text-muted-foreground leading-relaxed">
                  <Sparkles className="size-3.5 text-gold-deep shrink-0 mt-0.5" />
                  <span>
                    <strong>Individual Product Customization:</strong> In the <strong>Products</strong> tab, you can select which specific sizes appear on individual fragrances (for example, enabling 3ml/6ml/12ml for Attars, 50ml for Sprays, or disabling all sizes for Watches/Accessories).
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
              {/* Security Suite */}
            <div className="rounded-3xl border border-gold/40 bg-card p-6 sm:p-8 space-y-5 shadow-sm">
              <div className="flex items-center gap-2 pb-3 border-b border-border">
                <ShieldCheck className="size-5 text-gold-deep" />
                <h3 className="font-serif text-xl text-ink font-bold">Admin Security &amp; RBAC Access</h3>
              </div>

              <div className="space-y-3">
                <div className="p-4 rounded-2xl bg-pearl border border-gold/30 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-ink">
                    <span className="size-2 rounded-full bg-emerald-500 inline-block animate-pulse" />
                    Supabase Role-Based Access Control Active
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Access to this Management Console is strictly restricted to verified Supabase accounts possessing the <code className="px-1.5 py-0.5 rounded bg-background border border-gold/40 text-gold-deep font-mono text-[11px] font-bold">admin</code> role in <code className="text-[11px] font-mono">app_metadata</code> or the <code className="text-[11px] font-mono">admin_users</code> registry. Master PIN logins have been decommissioned.
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-background border border-border flex items-center justify-between text-xs">
                  <span className="text-muted-foreground font-medium">Current Session Operator</span>
                  <span className="font-mono font-semibold text-gold-deep">{currentAdminEmail}</span>
                </div>
              </div>

              {/* Supabase Auth Staff Management Quicklink */}
              <div className="p-3.5 rounded-2xl bg-pearl border border-gold/30 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-ink flex items-center gap-1.5">
                    <ShieldCheck className="size-4 text-gold-deep" />
                    Supabase Staff Accounts
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">
                    Manage login users & permissions directly in your Supabase Auth dashboard.
                  </div>
                </div>
                <a
                  href="https://supabase.com/dashboard/project/jpabwkunidenjazbyugh/auth/users"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-full btn-gold text-[10px] uppercase tracking-wider font-semibold flex items-center gap-1 shrink-0"
                >
                  Manage Users <ExternalLink className="size-3" />
                </a>
              </div>

              {/* Data Restore Section */}
              <div className="pt-4 border-t border-border space-y-3">
                <p className="text-xs font-bold text-ink">Restore Store Database Backup</p>
                <form onSubmit={handleRestoreBackup} className="space-y-2">
                  <textarea
                    rows={2}
                    placeholder="Paste backup JSON data here to restore..."
                    value={backupJsonInput}
                    onChange={(e) => setBackupJsonInput(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-background font-mono text-ink resize-none focus:outline-none focus:border-gold"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-full border border-border text-xs uppercase tracking-wider text-ink hover:bg-muted font-semibold flex items-center gap-1.5"
                  >
                    <Upload className="size-3.5" />
                    Restore Database
                  </button>
                </form>
              </div>
            </div>

            {/* High-Speed Acceleration & Cache Control */}
            <div className="rounded-3xl border border-gold/40 bg-card p-6 sm:p-8 space-y-6 shadow-sm relative overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border/80">
                <div className="flex items-center gap-3">
                  <div className="size-10 rounded-2xl bg-gold/15 border border-gold/30 grid place-items-center text-gold-deep shadow-xs">
                    <Zap className="size-5" />
                  </div>
                  <div>
                    <h3 className="font-serif text-xl text-ink font-bold flex items-center gap-2">
                      Maison Performance Cache System
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 font-bold uppercase tracking-wider">
                        Active SWR
                      </span>
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      In-Memory Server Cache, Stale-While-Revalidate, Database Stampede Protection &amp; CDN Headers.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handlePurgeCache}
                  disabled={isPurgingCache}
                  className="btn-gold btn-gold-hover px-5 py-2.5 rounded-full text-xs font-bold uppercase tracking-wider flex items-center gap-2 shadow-md cursor-pointer self-start sm:self-auto disabled:opacity-60"
                >
                  <RotateCcw className={`size-3.5 ${isPurgingCache ? "animate-spin" : ""}`} />
                  {isPurgingCache ? "Purging Cache..." : "Purge & Revalidate Cache"}
                </button>
              </div>

              {/* Cache Telemetry Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                <div className="p-4 rounded-2xl bg-pearl/60 border border-border/80 space-y-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                    Cache Hit Ratio
                  </span>
                  <div className="flex items-baseline gap-1">
                    <span className="font-serif text-2xl font-bold text-ink">
                      {cacheStats ? `${cacheStats.hitRatio}%` : "100%"}
                    </span>
                    <span className="text-[10px] text-emerald-600 font-semibold">Instant (0ms)</span>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-pearl/60 border border-border/80 space-y-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                    Server Cached Keys
                  </span>
                  <div className="flex items-baseline gap-1">
                    <span className="font-serif text-2xl font-bold text-ink">
                      {cacheStats ? cacheStats.totalKeys : 4}
                    </span>
                    <span className="text-[10px] text-muted-foreground">keys active</span>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-pearl/60 border border-border/80 space-y-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                    Server Memory TTL
                  </span>
                  <div className="flex items-baseline gap-1">
                    <span className="font-serif text-2xl font-bold text-ink">300s</span>
                    <span className="text-[10px] text-amber-600 font-semibold">+120s SWR Grace</span>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-pearl/60 border border-border/80 space-y-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                    Client Browser Cache
                  </span>
                  <div className="flex items-baseline gap-1">
                    <span className="font-serif text-2xl font-bold text-emerald-600">Active</span>
                    <span className="text-[10px] text-muted-foreground">Local SWR</span>
                  </div>
                </div>
              </div>

              {/* Cache Layer Architecture Details */}
              <div className="p-4 rounded-2xl bg-card border border-gold/20 text-xs text-muted-foreground space-y-2">
                <p className="font-semibold text-ink flex items-center gap-1.5">
                  <ShieldCheck className="size-4 text-gold-deep" />
                  How the Maison Cache System Accelerates Your Store:
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px] pt-1">
                  <div className="p-2.5 rounded-xl bg-pearl/40 border border-border/60">
                    <strong className="text-ink block mb-0.5">1. Server In-Memory Cache</strong>
                    Product catalog, store settings, and reviews are stored in server RAM. Visitors experience sub-5ms load times without waiting for remote database roundtrips.
                  </div>
                  <div className="p-2.5 rounded-xl bg-pearl/40 border border-border/60">
                    <strong className="text-ink block mb-0.5">2. Smart Auto-Invalidation</strong>
                    Whenever you add/edit fragrances, update prices, or save shipping rules, the cache automatically purges relevant tags so updates appear instantly.
                  </div>
                  <div className="p-2.5 rounded-xl bg-pearl/40 border border-border/60">
                    <strong className="text-ink block mb-0.5">3. Client &amp; HTTP Cache</strong>
                    Browser localStorage caches state to prevent layout shifts. Media and images are delivered with immutable CDN caching headers.
                  </div>
                </div>
              </div>
            </div>

            {/* Card: Automated Order Notifications & Email Transporter */}
            <div className="rounded-3xl border border-border/80 bg-card p-6 sm:p-8 space-y-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
                <div className="flex items-center gap-3">
                  <div className="size-10 rounded-full bg-gold/15 border border-gold/40 grid place-items-center shrink-0">
                    <Mail className="size-5 text-gold-deep" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-serif text-xl sm:text-2xl text-ink font-bold">
                        Automated Order Notifications &amp; Invoices
                      </h3>
                      <span
                        className={`text-xs font-mono font-bold px-2.5 py-0.5 rounded-full border ${
                          emailConfig.isConfigured
                            ? "bg-emerald-500/15 text-emerald-700 border-emerald-500/30"
                            : "bg-amber-500/15 text-amber-700 border-amber-500/30"
                        }`}
                      >
                        {emailConfig.isConfigured
                          ? `✓ Active (${emailConfig.provider.toUpperCase()})`
                          : "⚠ Configuration Required"}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Dispatches official branded PDF-ready tax invoices to customers and instant order alerts to management upon checkout.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={fetchEmailConfig}
                    className="px-3.5 py-2 rounded-full border border-border bg-background text-xs text-muted-foreground hover:text-ink font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="Reload email settings from database"
                  >
                    <RotateCcw className="size-3.5" />
                    Refresh Status
                  </button>
                </div>
              </div>

              {/* Provider Selection Bar */}
              <div className="space-y-3">
                <label className="block text-[11px] uppercase tracking-wider text-ink font-bold">
                  Select Email Dispatch Provider
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => setEmailConfig({ ...emailConfig, provider: "resend" })}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                      emailConfig.provider === "resend"
                        ? "border-gold bg-gold/10 shadow-xs ring-1 ring-gold"
                        : "border-border bg-background hover:bg-muted/30"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <strong className="text-sm text-ink font-bold">Resend API</strong>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700">
                        Recommended
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      Cloud REST API. Free 3,000 emails/month. 100% reliable on Vercel with zero SMTP port blocks.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setEmailConfig({ ...emailConfig, provider: "gmail" })}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                      emailConfig.provider === "gmail"
                        ? "border-gold bg-gold/10 shadow-xs ring-1 ring-gold"
                        : "border-border bg-background hover:bg-muted/30"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <strong className="text-sm text-ink font-bold">Gmail SMTP</strong>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-pearl border border-border text-ink">
                        Google App Pass
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      Send directly from your Google account using a 16-character Google App Password with 2FA.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setEmailConfig({ ...emailConfig, provider: "smtp" })}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                      emailConfig.provider === "smtp"
                        ? "border-gold bg-gold/10 shadow-xs ring-1 ring-gold"
                        : "border-border bg-background hover:bg-muted/30"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <strong className="text-sm text-ink font-bold">Custom SMTP</strong>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-pearl border border-border text-ink">
                        Dedicated Relay
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      Connect your own corporate mail server or transactional relay (SendGrid, Mailgun, Brevo).
                    </p>
                  </button>
                </div>
              </div>

              {/* Provider Quick Setup Guidance Banner */}
              {emailConfig.provider === "resend" && (
                <div className="p-4 rounded-2xl bg-pearl/60 border border-gold/30 text-xs text-muted-foreground space-y-1.5">
                  <p className="font-semibold text-ink flex items-center gap-1.5">
                    <Sparkles className="size-4 text-gold-deep" />
                    How to Setup Resend in 30 Seconds (Free):
                  </p>
                  <ol className="list-decimal list-inside space-y-1 text-[11px] pl-1">
                    <li>
                      Create a free account at{" "}
                      <a
                        href="https://resend.com"
                        target="_blank"
                        rel="noreferrer"
                        className="text-gold-deep underline font-semibold"
                      >
                        resend.com
                      </a>
                    </li>
                    <li>Generate an API Key (starts with <code className="font-mono bg-pearl px-1 rounded">re_</code>) and paste it below.</li>
                    <li>
                      For testing, leave sender as <code className="font-mono bg-pearl px-1 rounded">onboarding@resend.dev</code> or add your domain to dispatch to all customers.
                    </li>
                  </ol>
                </div>
              )}

              {emailConfig.provider === "gmail" && (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-muted-foreground space-y-1.5">
                  <p className="font-semibold text-amber-900 flex items-center gap-1.5">
                    <KeyRound className="size-4 text-amber-600" />
                    Important: Google Requires a 16-Character App Password (Not your normal password):
                  </p>
                  <ol className="list-decimal list-inside space-y-1 text-[11px] text-amber-950 pl-1">
                    <li>Enable <strong>2-Step Verification (2FA)</strong> on your Google Account if not already active.</li>
                    <li>
                      Go directly to{" "}
                      <a
                        href="https://myaccount.google.com/apppasswords"
                        target="_blank"
                        rel="noreferrer"
                        className="text-amber-800 underline font-bold"
                      >
                        myaccount.google.com/apppasswords
                      </a>
                    </li>
                    <li>Name it &quot;Mshaies Store&quot; and generate the 16-character code. Paste the 16 letters below.</li>
                  </ol>
                </div>
              )}

              {/* Form Controls */}
              <form onSubmit={handleSaveEmailConfig} className="space-y-4">
                {/* Resend Fields */}
                {emailConfig.provider === "resend" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                        Resend API Key *
                      </label>
                      <input
                        type="password"
                        required
                        placeholder="re_xxxxxxxxxxxxxxxxxxxx"
                        value={emailConfig.resendApiKey}
                        onChange={(e) => setEmailConfig({ ...emailConfig, resendApiKey: e.target.value })}
                        className="w-full px-4 py-2.5 rounded-xl border border-border bg-background font-mono text-xs text-ink focus:border-gold focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                        From Sender Address
                      </label>
                      <input
                        type="text"
                        placeholder="M.shaies Fragrances <onboarding@resend.dev>"
                        value={emailConfig.emailFrom}
                        onChange={(e) => setEmailConfig({ ...emailConfig, emailFrom: e.target.value })}
                        className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {/* Gmail Fields */}
                {emailConfig.provider === "gmail" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                        Gmail Account Address *
                      </label>
                      <input
                        type="email"
                        required
                        placeholder="m.shaiesfragrances@gmail.com"
                        value={emailConfig.gmailUser}
                        onChange={(e) => setEmailConfig({ ...emailConfig, gmailUser: e.target.value })}
                        className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                        16-Character Google App Password *
                      </label>
                      <input
                        type="password"
                        required
                        placeholder="e.g. abcd efgh ijkl mnop"
                        value={emailConfig.gmailAppPassword}
                        onChange={(e) => setEmailConfig({ ...emailConfig, gmailAppPassword: e.target.value })}
                        className="w-full px-4 py-2.5 rounded-xl border border-border bg-background font-mono text-xs text-ink focus:border-gold focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {/* Custom SMTP Fields */}
                {emailConfig.provider === "smtp" && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                          SMTP Host *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="smtp.example.com"
                          value={emailConfig.smtpHost}
                          onChange={(e) => setEmailConfig({ ...emailConfig, smtpHost: e.target.value })}
                          className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                          SMTP Port *
                        </label>
                        <input
                          type="number"
                          required
                          placeholder="465 or 587"
                          value={emailConfig.smtpPort}
                          onChange={(e) => setEmailConfig({ ...emailConfig, smtpPort: Number(e.target.value) })}
                          className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                          SMTP Username *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="user@example.com"
                          value={emailConfig.smtpUser}
                          onChange={(e) => setEmailConfig({ ...emailConfig, smtpUser: e.target.value })}
                          className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                          SMTP Password *
                        </label>
                        <input
                          type="password"
                          required
                          placeholder="SMTP Password"
                          value={emailConfig.smtpPass}
                          onChange={(e) => setEmailConfig({ ...emailConfig, smtpPass: e.target.value })}
                          className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Management Notification Recipient */}
                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                    Store Management Alert Recipient (Receives copies of every new customer order) *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="m.shaiesfragrances@gmail.com"
                    value={emailConfig.adminEmail}
                    onChange={(e) => setEmailConfig({ ...emailConfig, adminEmail: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none"
                  />
                </div>

                <div className="pt-2 flex items-center justify-between gap-3 flex-wrap">
                  <p className="text-[11px] text-muted-foreground">
                    Settings are stored in your secure Supabase database and take effect immediately across all servers.
                  </p>
                  <button
                    type="submit"
                    disabled={isSavingEmailConfig}
                    className="btn-gold btn-gold-hover px-6 py-2.5 rounded-full text-xs uppercase tracking-wider font-bold flex items-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingEmailConfig ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Check className="size-3.5" />
                    )}
                    Save Email Settings
                  </button>
                </div>
              </form>

              {/* Instant Live Test Tool */}
              <div className="pt-4 border-t border-border/80">
                <div className="p-4 sm:p-5 rounded-2xl bg-pearl/40 border border-gold/30 space-y-3">
                  <div className="flex items-center gap-2">
                    <Zap className="size-4 text-gold-deep" />
                    <h4 className="font-serif text-sm font-bold text-ink">
                      Live Email Transmission Verification Tool
                    </h4>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Send a test email right now to verify whether your credentials and server connection are working properly.
                  </p>

                  <div className="flex flex-col sm:flex-row items-center gap-2.5 max-w-lg">
                    <input
                      type="email"
                      value={testRecipient}
                      onChange={(e) => setTestRecipient(e.target.value)}
                      placeholder="Enter test recipient email..."
                      className="w-full px-4 py-2 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSendTestEmail}
                      disabled={isTestingEmail}
                      className="w-full sm:w-auto px-5 py-2 rounded-xl bg-ink text-gold hover:bg-black text-xs uppercase tracking-wider font-bold whitespace-nowrap flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {isTestingEmail ? (
                        <>
                          <Loader2 className="size-3.5 animate-spin" />
                          Testing...
                        </>
                      ) : (
                        <>
                          <Mail className="size-3.5" />
                          Send Test Email
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Card: Marketing Pixels & Advertising Analytics (Google GMP & Meta Pixel) */}
            <div className="rounded-3xl border border-border/80 bg-card p-6 sm:p-8 space-y-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
                <div className="flex items-center gap-3">
                  <div className="size-11 rounded-2xl bg-indigo-500/15 border border-indigo-500/40 grid place-items-center shrink-0">
                    <Activity className="size-5 text-indigo-600" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-serif text-xl sm:text-2xl text-ink font-bold">
                        Marketing Pixels & Advertising Analytics
                      </h3>
                      <span className="text-[10px] font-mono font-bold bg-indigo-500/15 text-indigo-700 border border-indigo-500/30 px-2.5 py-0.5 rounded-full">
                        Meta Pixel & Google GMP / GA4
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Enter your tracking IDs below to dynamically activate conversion tracking on the storefront without touching code.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isSavingSettings}
                    onClick={handleSaveSettings}
                    className="btn-gold btn-gold-hover px-5 py-2.5 rounded-full text-xs uppercase tracking-wider font-bold flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    <Check className="size-3.5" />
                    <span>{isSavingSettings ? "Saving..." : "Save Pixels to Database"}</span>
                  </button>
                </div>
              </div>

              {lastSavedStatus && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl flex items-center gap-2 text-xs text-emerald-800 font-medium">
                  <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
                  <span>{lastSavedStatus}</span>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* 1. Meta (Facebook / Instagram) Pixel */}
                <div className="rounded-2xl border border-border/80 bg-background/50 p-5 sm:p-6 space-y-4">
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-border/60">
                    <div className="flex items-center gap-2.5">
                      <div className="size-9 rounded-xl bg-blue-500/15 border border-blue-500/40 grid place-items-center shrink-0">
                        <Share2 className="size-4 text-blue-600" />
                      </div>
                      <div>
                        <h4 className="font-serif text-base text-ink font-bold">Meta (Facebook & Instagram) Pixel</h4>
                        <p className="text-[11px] text-muted-foreground">For Facebook & Instagram Ads Conversion Tracking</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSettingsForm({ ...settingsForm, metaPixelEnabled: !settingsForm.metaPixelEnabled })}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        settingsForm.metaPixelEnabled ? "bg-emerald-600" : "bg-zinc-300 dark:bg-zinc-700"
                      }`}
                      role="switch"
                      aria-checked={settingsForm.metaPixelEnabled}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                          settingsForm.metaPixelEnabled ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[11px] uppercase tracking-wider text-ink font-bold">
                          Meta Pixel ID / Dataset ID
                        </label>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                            settingsForm.metaPixelEnabled && settingsForm.metaPixelId?.trim()
                              ? "bg-emerald-500/15 text-emerald-800 border border-emerald-500/30"
                              : settingsForm.metaPixelEnabled
                              ? "bg-amber-500/15 text-amber-800 border border-amber-500/30"
                              : "bg-zinc-500/10 text-zinc-500 border border-zinc-500/20"
                          }`}
                        >
                          {settingsForm.metaPixelEnabled && settingsForm.metaPixelId?.trim()
                            ? "● Active on Store"
                            : settingsForm.metaPixelEnabled
                            ? "⚠ ID Required"
                            : "○ Disabled"}
                        </span>
                      </div>
                      <input
                        type="text"
                        value={settingsForm.metaPixelId || ""}
                        onChange={(e) => setSettingsForm({ ...settingsForm, metaPixelId: e.target.value.trim() })}
                        placeholder="e.g. 123456789012345"
                        className="w-full px-4 py-2.5 rounded-xl border border-border bg-card text-sm text-ink font-mono focus:border-gold focus:outline-none placeholder:text-muted-foreground/60"
                      />
                      <p className="text-[11px] text-muted-foreground mt-1.5 leading-relaxed">
                        Find in <strong className="text-ink">Meta Events Manager</strong> &gt; Data Sources &gt; Settings &gt; Dataset ID. Automatically tracks <code className="text-xs font-mono text-gold-deep">PageView</code>, <code className="text-xs font-mono text-gold-deep">ViewContent</code>, <code className="text-xs font-mono text-gold-deep">AddToCart</code>, <code className="text-xs font-mono text-gold-deep">InitiateCheckout</code>, and <code className="text-xs font-mono text-gold-deep">Purchase</code>.
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-pearl border border-border/80 text-[11px] space-y-1 text-muted-foreground">
                      <div className="font-semibold text-ink flex items-center gap-1.5">
                        <Target className="size-3 text-gold-deep" />
                        <span>Fired Events on Storefront:</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1 text-[10px] font-mono pt-1">
                        <div>✓ PageView (Navigations)</div>
                        <div>✓ ViewContent (Products)</div>
                        <div>✓ AddToCart (Cart Drawer)</div>
                        <div>✓ InitiateCheckout (/checkout)</div>
                        <div className="col-span-2">✓ Purchase (Order Complete with PKR)</div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Google Marketing Platform / Google Tag / GA4 / GTM */}
                <div className="rounded-2xl border border-border/80 bg-background/50 p-5 sm:p-6 space-y-4">
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-border/60">
                    <div className="flex items-center gap-2.5">
                      <div className="size-9 rounded-xl bg-red-500/15 border border-red-500/40 grid place-items-center shrink-0">
                        <Globe className="size-4 text-red-600" />
                      </div>
                      <div>
                        <h4 className="font-serif text-base text-ink font-bold">Google GMP & Google Tag (GA4 / GTM / Ads)</h4>
                        <p className="text-[11px] text-muted-foreground">Google Analytics 4, Tag Manager, or Ads Conversion</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSettingsForm({ ...settingsForm, googleTagEnabled: !settingsForm.googleTagEnabled })}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        settingsForm.googleTagEnabled ? "bg-emerald-600" : "bg-zinc-300 dark:bg-zinc-700"
                      }`}
                      role="switch"
                      aria-checked={settingsForm.googleTagEnabled}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                          settingsForm.googleTagEnabled ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[11px] uppercase tracking-wider text-ink font-bold">
                          Google Tag / GA4 / GTM ID
                        </label>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                            settingsForm.googleTagEnabled && settingsForm.googleTagId?.trim()
                              ? "bg-emerald-500/15 text-emerald-800 border border-emerald-500/30"
                              : settingsForm.googleTagEnabled
                              ? "bg-amber-500/15 text-amber-800 border border-amber-500/30"
                              : "bg-zinc-500/10 text-zinc-500 border border-zinc-500/20"
                          }`}
                        >
                          {settingsForm.googleTagEnabled && settingsForm.googleTagId?.trim()
                            ? settingsForm.googleTagId.trim().toUpperCase().startsWith("GTM-")
                              ? "● GTM Active"
                              : settingsForm.googleTagId.trim().toUpperCase().startsWith("G-")
                              ? "● GA4 Active"
                              : "● Active on Store"
                            : settingsForm.googleTagEnabled
                            ? "⚠ ID Required"
                            : "○ Disabled"}
                        </span>
                      </div>
                      <input
                        type="text"
                        value={settingsForm.googleTagId || ""}
                        onChange={(e) => setSettingsForm({ ...settingsForm, googleTagId: e.target.value.trim() })}
                        placeholder="e.g. G-XXXXXXXXXX, GTM-XXXXXXX, or AW-XXXXXXXXX"
                        className="w-full px-4 py-2.5 rounded-xl border border-border bg-card text-sm text-ink font-mono focus:border-gold focus:outline-none placeholder:text-muted-foreground/60"
                      />
                      <p className="text-[11px] text-muted-foreground mt-1.5 leading-relaxed">
                        Supports <strong className="text-ink">G-XXXXXXXXXX</strong> (Google Analytics 4), <strong className="text-ink">GTM-XXXXXXX</strong> (Google Tag Manager), or <strong className="text-ink">AW-XXXXXXXXX</strong> (Google Ads).
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-pearl border border-border/80 text-[11px] space-y-1 text-muted-foreground">
                      <div className="font-semibold text-ink flex items-center gap-1.5">
                        <Zap className="size-3 text-gold-deep" />
                        <span>Google E-commerce Funnel DataLayer Events:</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1 text-[10px] font-mono pt-1">
                        <div>✓ page_view (Routes)</div>
                        <div>✓ view_item (Catalog)</div>
                        <div>✓ add_to_cart (Cart actions)</div>
                        <div>✓ begin_checkout (Checkout)</div>
                        <div className="col-span-2">✓ purchase (Transaction ID & Total in PKR)</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Test & Diagnostic Bar */}
              <div className="p-4 rounded-2xl bg-pearl/70 border border-gold/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="size-8 rounded-lg bg-gold/20 border border-gold/40 grid place-items-center shrink-0">
                    <Activity className="size-4 text-gold-deep" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-ink">Pixel Diagnostic Simulator</div>
                    <p className="text-[11px] text-muted-foreground">
                      Verify that tags respond in your browser console and browser extensions (Meta Pixel Helper / Google Tag Assistant).
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window !== "undefined") {
                        const hasMeta = !!window.fbq;
                        const hasGoogle = !!window.gtag || !!window.dataLayer;
                        console.log("[Diagnostic Simulator] Status:", {
                          metaActive: hasMeta,
                          metaPixelId: settingsForm.metaPixelId,
                          metaEnabled: settingsForm.metaPixelEnabled,
                          googleActive: hasGoogle,
                          googleTagId: settingsForm.googleTagId,
                          googleEnabled: settingsForm.googleTagEnabled,
                        });
                        if (hasMeta) window.fbq("trackCustom", "MshaiesAdminTestEvent", { time: new Date().toISOString() });
                        if (window.gtag) window.gtag("event", "mshaies_admin_test", { time: new Date().toISOString() });
                        toast.success(`Diagnostic ping sent! Meta: ${hasMeta ? "Connected" : "Not mounted yet"}, Google: ${hasGoogle ? "Connected" : "Not mounted yet"}. Check DevTools Console.`);
                      }
                    }}
                    className="px-4 py-2 rounded-xl border border-border bg-card hover:bg-accent text-xs font-semibold text-ink transition-colors cursor-pointer"
                  >
                    Send Diagnostic Ping
                  </button>

                  <button
                    type="button"
                    disabled={isSavingSettings}
                    onClick={handleSaveSettings}
                    className="btn-gold btn-gold-hover px-5 py-2 rounded-xl text-xs uppercase tracking-wider font-bold flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    <Check className="size-3.5" />
                    <span>{isSavingSettings ? "Saving..." : "Save Settings"}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Shipping & Store Rules */}
            <div className="rounded-3xl border border-border/80 bg-card p-6 sm:p-8 space-y-5 shadow-sm">
              <div className="flex items-center gap-2 pb-3 border-b border-border">
                <Truck className="size-5 text-gold-deep" />
                <h3 className="font-serif text-xl text-ink font-bold">Shipping & Contact Rules</h3>
              </div>

              <form onSubmit={handleSaveSettings} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Free Shipping Over (PKR)
                    </label>
                    <input
                      type="number"
                      value={settingsForm.freeShippingThreshold}
                      onChange={(e) => setSettingsForm({ ...settingsForm, freeShippingThreshold: Number(e.target.value) })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Standard Courier Fee (PKR)
                    </label>
                    <input
                      type="number"
                      value={settingsForm.standardShippingFee}
                      onChange={(e) => setSettingsForm({ ...settingsForm, standardShippingFee: Number(e.target.value) })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Cash on Delivery (COD) Fee (PKR)
                    </label>
                    <input
                      type="number"
                      value={settingsForm.codFee ?? 0}
                      onChange={(e) => setSettingsForm({ ...settingsForm, codFee: Number(e.target.value) })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none font-semibold text-amber-700"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                    Store WhatsApp Helpline
                  </label>
                  <input
                    type="text"
                    value={settingsForm.whatsappNumber}
                    onChange={(e) => setSettingsForm({ ...settingsForm, whatsappNumber: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    placeholder="+923390001829"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Instagram Profile URL
                    </label>
                    <input
                      type="url"
                      value={settingsForm.instagramUrl || ""}
                      onChange={(e) => setSettingsForm({ ...settingsForm, instagramUrl: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none"
                      placeholder="https://www.instagram.com/m.shaiesfragrances"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Facebook Page URL
                    </label>
                    <input
                      type="url"
                      value={settingsForm.facebookUrl || ""}
                      onChange={(e) => setSettingsForm({ ...settingsForm, facebookUrl: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none"
                      placeholder="https://www.facebook.com/profile.php?id=..."
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      TikTok Profile URL
                    </label>
                    <input
                      type="url"
                      value={settingsForm.tiktokUrl || ""}
                      onChange={(e) => setSettingsForm({ ...settingsForm, tiktokUrl: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none"
                      placeholder="https://www.tiktok.com/@mshaiesfragrances"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                    Store Concierge Email
                  </label>
                  <input
                    type="email"
                    value={settingsForm.contactEmail}
                    onChange={(e) => setSettingsForm({ ...settingsForm, contactEmail: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    placeholder="info@mshaies.com"
                  />
                </div>

                {/* Direct Mobile Accounts Suite (No Corporate Merchant Account Required) */}
                <div className="p-4 sm:p-5 rounded-2xl bg-pearl border border-gold/40 space-y-3.5">
                  <div className="flex items-center justify-between border-b border-gold/30 pb-2">
                    <div className="flex items-center gap-2">
                      <Smartphone className="size-4 text-gold-deep" />
                      <span className="text-xs uppercase tracking-wider text-ink font-bold">
                        Direct Mobile Accounts (No Merchant API Needed)
                      </span>
                    </div>
                    <span className="text-[10px] text-emerald-700 font-bold bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                      JazzCash · Easypaisa · NayaPay
                    </span>
                  </div>

                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    Direct mobile transfers enable customers to pay directly to your personal mobile account without requiring corporate merchant gateway contracts or NTN integration. Customers enter their transaction TID and send proof to your WhatsApp.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] uppercase tracking-wider text-ink font-bold mb-1">
                        Recipient Account Title
                      </label>
                      <input
                        type="text"
                        value={settingsForm.paymentAccountTitle || "Muhammad Shees"}
                        onChange={(e) => setSettingsForm({ ...settingsForm, paymentAccountTitle: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none font-semibold"
                        placeholder="Muhammad Shees"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] uppercase tracking-wider text-ink font-bold mb-1">
                        Primary Mobile / Raast Number
                      </label>
                      <input
                        type="text"
                        value={settingsForm.paymentAccountNumber || "03325568922"}
                        onChange={(e) => setSettingsForm({ 
                          ...settingsForm, 
                          paymentAccountNumber: e.target.value,
                          paymentAccountFormatted: e.target.value.length === 11 ? `${e.target.value.slice(0, 4)} ${e.target.value.slice(4)}` : e.target.value,
                        })}
                        className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none font-mono"
                        placeholder="03325568922"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-ink font-bold mb-1">
                      WhatsApp Receipt Helpline (With Country Code)
                    </label>
                    <input
                      type="text"
                      value={settingsForm.paymentWhatsapp || "+923390001829"}
                      onChange={(e) => setSettingsForm({ ...settingsForm, paymentWhatsapp: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none font-mono"
                      placeholder="+923390001829"
                    />
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-pearl/60 border border-border/80">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] uppercase tracking-wider text-ink font-bold">Google Gemini AI Engine</span>
                    <span className="text-[10px] text-emerald-600 font-bold bg-emerald-500/10 px-2 py-0.5 rounded-full">Server Environment Protected</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    The AI Scent Sommelier & Chatbot API keys are securely loaded on the backend via <code className="text-gold-deep font-mono font-semibold">GEMINI_API_KEY</code> to safeguard your credentials from browser exposure.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={isSavingSettings}
                  className="w-full btn-gold btn-gold-hover py-3.5 rounded-full text-xs uppercase tracking-widest font-bold flex items-center justify-center gap-2 shadow-md disabled:opacity-50 cursor-pointer"
                >
                  <Check className="size-4" />
                  <span>{isSavingSettings ? "Saving to Database..." : "Save Store Settings to Database"}</span>
                </button>
              </form>
            </div>

            </div>
          </div>
        )}

        {/* TAB 8: CATEGORIES */}
        {activeTab === "categories" && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="md:col-span-1 rounded-3xl border border-border/80 bg-card p-6 space-y-4">
              <h2 className="font-serif text-xl text-ink">Add Category</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const name = newCategoryName.trim();
                  if (!name) return;
                  const toastId = toast.loading(`Saving category "${name}" to database...`);
                  const res = await addCategory(name);
                  if (!res.success) {
                    toast.error(res.error || "Could not save category to database.", { id: toastId });
                    return;
                  }
                  toast.success(`Your changes are saved! Category "${name}" saved to database.`, { id: toastId });
                  setNewCategoryName("");
                }}
                className="space-y-3"
              >
                <input
                  type="text"
                  required
                  placeholder="e.g. Oud Attars"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                />
                <button
                  type="submit"
                  className="w-full btn-gold btn-gold-hover py-3 rounded-full text-xs uppercase tracking-widest font-semibold flex items-center justify-center gap-2"
                >
                  <Plus className="size-4" />
                  Create Category
                </button>
              </form>
            </div>

            <div className="md:col-span-2 rounded-3xl border border-border/80 bg-card p-6">
              <h2 className="font-serif text-xl text-ink mb-4">Active Categories</h2>
              <div className="divide-y divide-border/60">
                {categories.map((cat) => (
                  <div key={cat} className="py-3 flex items-center justify-between">
                    <span className="font-medium text-sm text-ink">{cat}</span>
                    {cat !== "All" && (
                      <button
                        onClick={async () => {
                          const toastId = toast.loading(`Deleting category "${cat}"...`);
                          const res = await deleteCategory(cat);
                          if (!res.success) {
                            toast.error(res.error || "Could not delete category from database.", { id: toastId });
                            return;
                          }
                          toast.success(`Your changes are saved! Deleted category "${cat}".`, { id: toastId });
                        }}
                        className="text-muted-foreground hover:text-destructive p-1"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 9: CAREERS & JOB POSTINGS */}
        {activeTab === "jobs" && (
          <div className="space-y-6">
            {/* Header with KPI Cards & Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-3xl border border-border/80 bg-card shadow-sm">
              <div>
                <div className="flex items-center gap-2">
                  <Briefcase className="size-5 text-gold-deep" />
                  <h2 className="font-serif text-2xl text-ink">Maison Careers & Job Vacancies</h2>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Post artisanal opportunities, manage position requirements, and recruit team members. Live on <Link to="/careers" target="_blank" className="text-gold-deep underline font-medium">/careers</Link>.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <Link
                  to="/careers"
                  target="_blank"
                  className="px-4 py-2.5 rounded-full border border-border text-xs uppercase tracking-wider text-muted-foreground hover:text-ink hover:border-gold/40 transition-colors flex items-center gap-1.5"
                >
                  <ExternalLink className="size-3.5" />
                  View Public Page
                </Link>
                <button
                  onClick={() => {
                    setEditingJob(null);
                    setJobForm({
                      title: "",
                      department: "Perfumery Studio",
                      location: "Pakistan Studio / Nationwide",
                      type: "Full-Time",
                      experience: "1-3 Years",
                      salaryRange: "PKR 85,000 - 140,000 / Month",
                      description: "",
                      requirementsText: "",
                      benefitsText: "",
                      status: "Open",
                    });
                    setShowAddJobModal(true);
                  }}
                  className="btn-gold btn-gold-hover px-5 py-2.5 rounded-full text-xs uppercase tracking-wider font-bold flex items-center gap-2 shadow-md cursor-pointer"
                >
                  <UserPlus className="size-4" />
                  Post New Vacancy
                </button>
              </div>
            </div>

            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl bg-card border border-border/80 shadow-xs flex items-center justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Total Postings</p>
                  <p className="font-serif text-2xl text-ink font-bold mt-0.5">{jobs.length}</p>
                </div>
                <div className="size-10 rounded-full bg-pearl border border-gold/30 grid place-items-center">
                  <Briefcase className="size-4 text-gold-deep" />
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-card border border-border/80 shadow-xs flex items-center justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Active Openings</p>
                  <p className="font-serif text-2xl text-emerald-600 font-bold mt-0.5">
                    {jobs.filter((j) => j.status === "Open").length}
                  </p>
                </div>
                <div className="size-10 rounded-full bg-emerald-500/10 border border-emerald-500/30 grid place-items-center">
                  <Check className="size-4 text-emerald-600" />
                </div>
              </div>

              <button
                type="button"
                onClick={() => setJobsSubTab("applications")}
                className="p-4 rounded-2xl bg-card border border-border/80 hover:border-gold/50 shadow-xs flex items-center justify-between text-left transition-all cursor-pointer"
              >
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Received Applications</p>
                  <p className="font-serif text-2xl text-ink font-bold mt-0.5">
                    {Math.max(jobApplications.length, jobs.reduce((acc, j) => acc + (j.applicantCount || 0), 0))}
                  </p>
                </div>
                <div className="size-10 rounded-full bg-amber-500/10 border border-amber-500/30 grid place-items-center">
                  <Users className="size-4 text-amber-600" />
                </div>
              </button>
            </div>

            {/* Sub-tab Switcher: Vacancies vs Received Applications */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex p-1 rounded-2xl bg-card border border-border/80 shadow-xs">
                <button
                  type="button"
                  onClick={() => setJobsSubTab("vacancies")}
                  className={`px-4 py-2 rounded-xl text-xs uppercase tracking-wider font-bold transition-all cursor-pointer flex items-center gap-2 ${
                    jobsSubTab === "vacancies"
                      ? "bg-ink text-gold shadow-xs"
                      : "text-muted-foreground hover:text-ink"
                  }`}
                >
                  <Briefcase className="size-3.5" />
                  Job Vacancies ({jobs.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setJobsSubTab("applications");
                    loadJobApplications();
                  }}
                  className={`px-4 py-2 rounded-xl text-xs uppercase tracking-wider font-bold transition-all cursor-pointer flex items-center gap-2 ${
                    jobsSubTab === "applications"
                      ? "bg-ink text-gold shadow-xs"
                      : "text-muted-foreground hover:text-ink"
                  }`}
                >
                  <Users className="size-3.5" />
                  Received Applications ({jobApplications.length})
                  {jobApplications.filter((a) => a.status === "New").length > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-bold">
                      {jobApplications.filter((a) => a.status === "New").length} New
                    </span>
                  )}
                </button>
              </div>

              {jobsSubTab === "applications" && (
                <button
                  type="button"
                  onClick={loadJobApplications}
                  disabled={loadingJobApplications}
                  className="px-3.5 py-2 rounded-xl border border-border text-xs uppercase tracking-wider font-semibold text-muted-foreground hover:text-ink hover:border-gold/40 transition-colors cursor-pointer"
                >
                  {loadingJobApplications ? "Refreshing..." : "Refresh Inbox"}
                </button>
              )}
            </div>

            {jobsSubTab === "applications" ? (
              <div className="space-y-4">
                {loadingJobApplications && jobApplications.length === 0 ? (
                  <div className="p-10 text-center rounded-3xl border border-border/80 bg-card text-xs text-muted-foreground">
                    Loading candidate applications from database...
                  </div>
                ) : jobApplications.length === 0 ? (
                  <div className="p-12 text-center rounded-3xl border border-border/80 bg-card space-y-3">
                    <Users className="size-10 text-muted-foreground mx-auto opacity-50" />
                    <h3 className="font-serif text-lg text-ink font-semibold">No Applications Received Yet</h3>
                    <p className="text-xs text-muted-foreground max-w-md mx-auto">
                      When candidates apply on <span className="font-semibold text-ink">/careers</span>, their full details (Name, WhatsApp, Email, CV Link &amp; Cover Note) will appear right here AND be emailed immediately to <span className="font-semibold text-ink">m.shaiesfragrances@gmail.com</span>.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Filter Pills by Hiring Status */}
                    <div className="flex flex-wrap items-center gap-2">
                      {(["All", "New", "Reviewed", "Shortlisted", "Hired", "Rejected"] as const).map((st) => {
                        const count =
                          st === "All"
                            ? jobApplications.length
                            : jobApplications.filter((a) => a.status === st).length;
                        const active = applicationStatusFilter === st;
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setApplicationStatusFilter(st)}
                            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                              active
                                ? "bg-ink text-gold border-gold/60 shadow-xs"
                                : "bg-card text-muted-foreground border-border hover:text-ink hover:border-gold/40"
                            }`}
                          >
                            {st} ({count})
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 gap-4">
                    {(applicationStatusFilter === "All"
                      ? jobApplications
                      : jobApplications.filter((a) => a.status === applicationStatusFilter)
                    ).map((app) => {
                      const digits = app.phone.replace(/[^0-9]/g, "");
                      const waPhone = digits.startsWith("0") ? `92${digits.slice(1)}` : digits;
                      const waLink = `https://wa.me/${waPhone}?text=${encodeURIComponent(
                        `Assalam-o-Alaikum ${app.name}, thank you for applying for the ${app.position} role at M.shaies Fragrances.`
                      )}`;
                      const safeCvHref = app.cvLink && /^https?:\/\//i.test(app.cvLink) ? app.cvLink : null;
                      return (
                        <div
                          key={app.id}
                          className={`p-6 rounded-3xl border bg-card shadow-xs space-y-4 ${
                            app.status === "New" ? "border-gold/60" : "border-border/80"
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="font-serif text-lg text-ink font-bold">{app.name}</h3>
                                <span className="text-[10px] uppercase tracking-wider font-bold text-gold-deep px-2.5 py-0.5 rounded-full bg-pearl border border-gold/30">
                                  {app.position}
                                </span>
                                <span
                                  className={`text-[10px] uppercase tracking-wider font-bold px-2.5 py-0.5 rounded-full border ${
                                    app.status === "New"
                                      ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30"
                                      : app.status === "Shortlisted" || app.status === "Hired"
                                        ? "bg-amber-500/15 text-amber-700 border-amber-500/30"
                                        : app.status === "Rejected"
                                          ? "bg-destructive/10 text-destructive border-destructive/30"
                                          : "bg-muted text-muted-foreground border-border"
                                  }`}
                                >
                                  {app.status}
                                </span>
                              </div>
                              <p className="text-[11px] text-muted-foreground">
                                Submitted: {new Date(app.submittedAt).toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short" })}
                              </p>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <select
                                value={app.status}
                                disabled={updatingAppId === app.id}
                                onChange={(e) =>
                                  handleUpdateApplicationStatus(
                                    app.id,
                                    e.target.value as StoredJobApplication["status"]
                                  )
                                }
                                className="px-3 py-1.5 rounded-xl border border-border bg-background text-xs font-semibold text-ink focus:border-gold focus:outline-none cursor-pointer disabled:opacity-50"
                              >
                                <option value="New">New</option>
                                <option value="Reviewed">Reviewed</option>
                                <option value="Shortlisted">Shortlisted</option>
                                <option value="Hired">Hired</option>
                                <option value="Rejected">Rejected</option>
                              </select>
                              <button
                                type="button"
                                onClick={() =>
                                  requestConfirm({
                                    title: "Delete Application",
                                    message: `Remove application from ${app.name} for "${app.position}"?`,
                                    confirmText: "Delete",
                                    cancelText: "Keep",
                                    isDestructive: true,
                                    icon: "trash",
                                    onConfirm: () => handleDeleteApplication(app.id),
                                  })
                                }
                                className="p-2 rounded-xl border border-border text-muted-foreground hover:text-destructive hover:border-destructive/40 transition-colors cursor-pointer"
                                title="Delete application"
                              >
                                <Trash2 className="size-4" />
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-xs">
                            <a
                              href={waLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition-colors"
                            >
                              WhatsApp: {app.phone}
                            </a>
                            <a
                              href={`mailto:${app.email}`}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-background text-ink hover:border-gold/50 transition-colors"
                            >
                              <Mail className="size-3.5 text-gold-deep" />
                              {app.email}
                            </a>
                            {safeCvHref ? (
                              <a
                                href={safeCvHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gold/40 bg-pearl text-gold-deep font-semibold hover:bg-gold hover:text-ink transition-colors"
                              >
                                <ExternalLink className="size-3.5" />
                                View CV / Portfolio
                              </a>
                            ) : app.cvLink ? (
                              <span className="px-3 py-1.5 rounded-xl border border-border bg-muted/40 text-muted-foreground">
                                CV: {app.cvLink}
                              </span>
                            ) : null}
                          </div>

                          {app.coverNote && (
                            <div className="p-3.5 rounded-2xl bg-pearl/50 border border-border/70 text-xs text-ink whitespace-pre-line leading-relaxed">
                              <span className="block text-[10px] uppercase tracking-wider text-muted-foreground font-bold mb-1">
                                Cover Note
                              </span>
                              {app.coverNote}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
            <>
            {/* Filters Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-2xl bg-card border border-border/80 shadow-xs">
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search job title, location..."
                  value={jobSearchQuery}
                  onChange={(e) => setJobSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">Department:</span>
                <select
                  value={jobDepartmentFilter}
                  onChange={(e) => setJobDepartmentFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none cursor-pointer"
                >
                  <option value="All">All Departments</option>
                  <option value="Perfumery Studio">Perfumery Studio</option>
                  <option value="Maison Retail">Maison Retail</option>
                  <option value="Commerce & Growth">Commerce & Growth</option>
                  <option value="Logistics & Packaging">Logistics & Packaging</option>
                </select>
              </div>
            </div>

            {/* Jobs Listing */}
            {(() => {
              const filteredJobs = jobs.filter((j) => {
                const matchSearch =
                  j.title.toLowerCase().includes(jobSearchQuery.toLowerCase()) ||
                  j.location.toLowerCase().includes(jobSearchQuery.toLowerCase()) ||
                  j.department.toLowerCase().includes(jobSearchQuery.toLowerCase());
                const matchDept = jobDepartmentFilter === "All" || j.department === jobDepartmentFilter;
                return matchSearch && matchDept;
              });

              if (filteredJobs.length === 0) {
                return (
                  <div className="p-12 text-center rounded-3xl border border-border/80 bg-card space-y-3">
                    <Briefcase className="size-10 text-muted-foreground mx-auto opacity-50" />
                    <h3 className="font-serif text-lg text-ink font-semibold">No Job Vacancies Found</h3>
                    <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                      Click &quot;Post New Vacancy&quot; above to create your first artisanal opening.
                    </p>
                  </div>
                );
              }

              return (
                <div className="grid grid-cols-1 gap-4">
                  {filteredJobs.map((job) => (
                    <div
                      key={job.id}
                      className={`p-6 rounded-3xl border bg-card shadow-xs transition-all flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5 ${
                        job.status === "Open" ? "border-gold/50" : "border-border/80 opacity-75"
                      }`}
                    >
                      <div className="space-y-2 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-[10px] uppercase tracking-wider font-bold px-2.5 py-0.5 rounded-full ${
                              job.status === "Open"
                                ? "bg-emerald-500/15 text-emerald-600 border border-emerald-500/30"
                                : "bg-muted text-muted-foreground border border-border"
                            }`}
                          >
                            ● {job.status === "Open" ? "Actively Hiring" : "Closed / Archived"}
                          </span>
                          <span className="text-[10px] uppercase tracking-wider font-bold text-gold-deep px-2.5 py-0.5 rounded-full bg-pearl border border-gold/30">
                            {job.department}
                          </span>
                          {job.salaryRange && (
                            <span className="text-[10px] uppercase tracking-wider font-semibold text-emerald-600 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30">
                              {job.salaryRange}
                            </span>
                          )}
                          <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground px-2 py-0.5 rounded-full bg-muted/60">
                            {job.type}
                          </span>
                          <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground px-2 py-0.5 rounded-full bg-muted/60">
                            Exp: {job.experience}
                          </span>
                        </div>

                        <h3 className="font-serif text-xl text-ink font-bold">{job.title}</h3>
                        <p className="text-xs text-muted-foreground leading-relaxed max-w-3xl">{job.description}</p>

                        {job.requirements && job.requirements.length > 0 && (
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground pt-1">
                            {job.requirements.slice(0, 3).map((req, i) => (
                              <span key={i} className="flex items-center gap-1.5">
                                <Check className="size-3 text-gold-deep" />
                                <span>{req}</span>
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground pt-2">
                          <span className="flex items-center gap-1">
                            <MapPin className="size-3 text-gold-deep" /> {job.location}
                          </span>
                          <span className="flex items-center gap-1">
                            <Clock className="size-3 text-gold-deep" /> Posted: {job.createdAt}
                          </span>
                          <span className="flex items-center gap-1">
                            <Users className="size-3 text-gold-deep" /> {job.applicantCount || 0} Inquiries
                          </span>
                        </div>
                      </div>

                      {/* Job Actions */}
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0 w-full lg:w-auto justify-end pt-3 lg:pt-0 border-t lg:border-t-0 border-border/60">
                        {/* Status Toggle */}
                        <button
                          onClick={async () => {
                            const res = await toggleJobStatus(job.id);
                            if (!res.success) {
                              toast.error(res.error || "Could not update job status.");
                            } else {
                              toast.success(`Vacancy marked as ${job.status === "Open" ? "Closed" : "Open"}.`);
                            }
                          }}
                          className={`px-3.5 py-2 rounded-xl text-xs uppercase tracking-wider font-semibold border transition-all cursor-pointer ${
                            job.status === "Open"
                              ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/20"
                              : "bg-muted text-muted-foreground border-border hover:text-ink"
                          }`}
                          title="Toggle Open/Closed status"
                        >
                          {job.status === "Open" ? "Close Role" : "Re-Open"}
                        </button>

                        <button
                          onClick={() => openEditJobModal(job)}
                          className="px-3.5 py-2 rounded-xl border border-border text-xs uppercase tracking-wider font-semibold text-ink bg-background hover:border-gold transition-colors cursor-pointer"
                        >
                          Edit
                        </button>

                        <button
                          onClick={() => {
                            if (typeof window !== "undefined") {
                              navigator.clipboard.writeText(`${window.location.origin}/careers`);
                              toast.success("Careers portal link copied to clipboard!");
                            }
                          }}
                          className="p-2 rounded-xl border border-border text-muted-foreground hover:text-ink hover:border-gold/40 transition-colors cursor-pointer"
                          title="Copy Careers link"
                        >
                          <Copy className="size-4" />
                        </button>

                        <button
                          onClick={() => {
                            requestConfirm({
                              title: "Delete Career Vacancy",
                              message: `Are you sure you want to delete the vacancy for "${job.title}"? This position will be removed from the public careers page.`,
                              confirmText: "Delete Vacancy",
                              cancelText: "Keep Role",
                              isDestructive: true,
                              icon: "trash",
                              onConfirm: async () => {
                                const res = await deleteJob(job.id);
                                if (!res.success) {
                                  toast.error(res.error || "Could not delete job vacancy.");
                                } else {
                                  toast.success("Vacancy removed.");
                                }
                              },
                            });
                          }}
                          className="p-2 rounded-xl border border-border text-muted-foreground hover:text-destructive hover:border-destructive/40 transition-colors cursor-pointer"
                          title="Delete vacancy"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
            </>
            )}
          </div>
        )}

        {/* Modal: Post / Edit Job */}
        {showAddJobModal && (
          <div className="fixed inset-0 z-50 bg-ink/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-card border border-gold/40 rounded-3xl p-6 sm:p-8 max-w-2xl w-full max-h-[90vh] overflow-y-auto space-y-6 shadow-2xl">
              <div className="flex items-center justify-between pb-4 border-b border-border">
                <div className="flex items-center gap-2.5">
                  <Briefcase className="size-5 text-gold-deep" />
                  <h3 className="font-serif text-2xl text-ink font-bold">
                    {editingJob ? "Edit Career Opportunity" : "Post New Career Opportunity"}
                  </h3>
                </div>
                <button
                  onClick={() => setShowAddJobModal(false)}
                  className="text-muted-foreground hover:text-ink text-sm font-semibold p-1"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSaveJob} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Job Position Title *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Master Attar Distiller & Nose"
                      value={jobForm.title}
                      onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Department
                    </label>
                    <select
                      value={jobForm.department}
                      onChange={(e) => setJobForm({ ...jobForm, department: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none cursor-pointer"
                    >
                      <option value="Perfumery Studio">Perfumery Studio</option>
                      <option value="Maison Retail">Maison Retail / Concierge</option>
                      <option value="Commerce & Growth">Commerce & Growth</option>
                      <option value="Logistics & Packaging">Logistics & Packaging</option>
                      <option value="Executive Management">Executive Management</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Location / Studio
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Remote / Nationwide"
                      value={jobForm.location}
                      onChange={(e) => setJobForm({ ...jobForm, location: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Employment Type
                    </label>
                    <select
                      value={jobForm.type}
                      onChange={(e) => setJobForm({ ...jobForm, type: e.target.value as any })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none cursor-pointer"
                    >
                      <option value="Full-Time">Full-Time</option>
                      <option value="Part-Time">Part-Time</option>
                      <option value="Contract">Contract</option>
                      <option value="Internship">Artisanal Apprenticeship / Internship</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Experience Required
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 1-3 Years or Fresh / Entry"
                      value={jobForm.experience}
                      onChange={(e) => setJobForm({ ...jobForm, experience: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Salary / Compensation (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. PKR 90,000 - 150,000 / Month"
                      value={jobForm.salaryRange}
                      onChange={(e) => setJobForm({ ...jobForm, salaryRange: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Status
                    </label>
                    <select
                      value={jobForm.status}
                      onChange={(e) => setJobForm({ ...jobForm, status: e.target.value as any })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none cursor-pointer"
                    >
                      <option value="Open">Open (Live on Careers Page)</option>
                      <option value="Closed">Closed / Internal Draft</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Job Description & Responsibilities *
                    </label>
                    <textarea
                      rows={4}
                      required
                      placeholder="Describe the primary artisan craft responsibilities, day-to-day workflow, and maison standards..."
                      value={jobForm.description}
                      onChange={(e) => setJobForm({ ...jobForm, description: e.target.value })}
                      className="w-full p-3.5 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none leading-relaxed"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Key Qualifications & Requirements (One per line)
                    </label>
                    <textarea
                      rows={3}
                      placeholder="Deep olfactory appreciation for aged oud&#10;Meticulous laboratory precision&#10;Strong communication skills in Urdu & English"
                      value={jobForm.requirementsText}
                      onChange={(e) => setJobForm({ ...jobForm, requirementsText: e.target.value })}
                      className="w-full p-3.5 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none leading-relaxed"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Maison Perks & Benefits (One per line)
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Monthly pure attars flacon allowance&#10;Health insurance & Eid festival bonus"
                      value={jobForm.benefitsText}
                      onChange={(e) => setJobForm({ ...jobForm, benefitsText: e.target.value })}
                      className="w-full p-3.5 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none leading-relaxed"
                    />
                  </div>
                </div>

                <div className="pt-4 flex items-center justify-end gap-3 border-t border-border">
                  <button
                    type="button"
                    onClick={() => setShowAddJobModal(false)}
                    className="px-5 py-2.5 rounded-full border border-border text-xs uppercase tracking-wider text-muted-foreground hover:text-ink cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingJob}
                    className="btn-gold btn-gold-hover px-6 py-2.5 rounded-full text-xs uppercase tracking-widest font-bold shadow-md cursor-pointer flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <Check className="size-4" />
                    {isSavingJob
                      ? "Saving..."
                      : editingJob
                        ? "Update Vacancy"
                        : "Publish Vacancy"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Add New Product */}
        {showAddModal && (
          <div className="fixed inset-0 z-50 bg-ink/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-card border border-gold/40 rounded-3xl p-6 sm:p-8 max-w-2xl w-full max-h-[90vh] overflow-y-auto space-y-6 shadow-2xl">
              <div className="flex items-center justify-between pb-4 border-b border-border">
                <h3 className="font-serif text-2xl text-ink">Add New Luxury Item</h3>
                <button
                  onClick={() => setShowAddModal(false)}
                  className="text-muted-foreground hover:text-ink text-sm font-semibold"
                >
                  ✕
                </button>
              </div>

              <form noValidate onSubmit={handleSaveNewProduct} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-medium mb-1">
                      Product Title *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Imperial Rose Attar"
                      value={newProduct.name}
                      onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-medium mb-1">
                      Price in PKR *
                    </label>
                    <input
                      type="number"
                      required
                      min={100}
                      placeholder="12500"
                      value={newProduct.price}
                      onChange={(e) => setNewProduct({ ...newProduct, price: Number(e.target.value) })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-medium mb-1">
                      Category
                    </label>
                    <select
                      value={newProduct.category}
                      onChange={(e) => setNewProduct({ ...newProduct, category: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    >
                      {categories.filter((c) => c !== "All").map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-medium mb-1">
                      Volume / Format
                    </label>
                    <input
                      type="text"
                      placeholder="12ml Pure Attar"
                      value={newProduct.volume}
                      onChange={(e) => setNewProduct({ ...newProduct, volume: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    />
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {["6ml Pure Attar", "12ml Pure Attar", "50ml Extrait", "100ml Extrait"].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setNewProduct({ ...newProduct, volume: preset })}
                          className="text-[10px] px-2 py-0.5 rounded-full border border-border/80 hover:border-gold hover:text-gold-deep bg-pearl transition-colors"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-medium mb-1">
                      Initial Stock
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={newProduct.stock}
                      onChange={(e) => setNewProduct({ ...newProduct, stock: Number(e.target.value) })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    />
                  </div>

                  {/* MULTI-IMAGE GALLERY MANAGER (Up to 5 Photos) */}
                  <ProductGalleryManager
                    images={newProduct.images || [newProduct.image || "/product-box.jpg"]}
                    onChange={(imgs) => setNewProduct({ ...newProduct, images: imgs, image: imgs[0] || "/product-box.jpg" })}
                    urlInput={newGalleryUrlInput}
                    setUrlInput={setNewGalleryUrlInput}
                  />

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-medium mb-1">
                      Key Notes / Specs
                    </label>
                    <input
                      type="text"
                      placeholder="Smoked Oud · Rose Absolute · Leather"
                      value={newProduct.notes}
                      onChange={(e) => setNewProduct({ ...newProduct, notes: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    />
                  </div>

                  {/* SENSORY & INTELLIGENCE INPUTS */}
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-medium mb-1">
                      Gender Target
                    </label>
                    <select
                      value={newProduct.gender}
                      onChange={(e) => setNewProduct({ ...newProduct, gender: e.target.value as any })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    >
                      <option value="Unisex">Unisex (Haute Parfumerie)</option>
                      <option value="Men">Men (Pour Homme)</option>
                      <option value="Women">Women (Pour Femme)</option>
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] uppercase tracking-wider text-ink font-medium">
                        Fragrance Family
                      </label>
                      <span className="text-[10px] text-muted-foreground">Editable Text</span>
                    </div>
                    <input
                      type="text"
                      list="fragrance-family-suggestions"
                      placeholder="e.g. Woody Oud, Floral Taif, Gourmand Vanilla..."
                      value={newProduct.fragranceFamily || ""}
                      onChange={(e) => setNewProduct({ ...newProduct, fragranceFamily: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    />
                    <datalist id="fragrance-family-suggestions">
                      <option value="Woody Oud" />
                      <option value="Floral Amber" />
                      <option value="Fresh Citrus" />
                      <option value="Oriental Spice" />
                      <option value="Leather Smoke" />
                      <option value="Gourmand Vanilla" />
                      <option value="Aquatic Fresh" />
                      <option value="Chypre Floral" />
                    </datalist>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {["Woody Oud", "Floral Amber", "Fresh Citrus", "Oriental Spice", "Leather Smoke", "Gourmand"].map((fam) => (
                        <button
                          key={fam}
                          type="button"
                          onClick={() => setNewProduct({ ...newProduct, fragranceFamily: fam })}
                          className={`text-[10px] px-2 py-0.5 rounded-full border transition-colors cursor-pointer ${
                            newProduct.fragranceFamily === fam
                              ? "bg-gold/20 border-gold text-gold-deep font-bold"
                              : "border-border bg-pearl/40 text-muted-foreground hover:text-ink"
                          }`}
                        >
                          {fam}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-medium mb-1">
                      Longevity on Skin (Hours)
                    </label>
                    <input
                      type="number"
                      min={6}
                      max={48}
                      value={newProduct.longevityHours}
                      onChange={(e) => setNewProduct({ ...newProduct, longevityHours: Number(e.target.value) })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-medium mb-1">
                      Sillage & Projection
                    </label>
                    <select
                      value={newProduct.sillageRating}
                      onChange={(e) => setNewProduct({ ...newProduct, sillageRating: e.target.value as any })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    >
                      <option value="Strong">Strong (Heavy Room Presence)</option>
                      <option value="Enormous">Enormous (Beast Mode Trail)</option>
                      <option value="Moderate">Moderate (Intimate Aura)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-medium mb-1">
                      Batch / Lot Number
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. MSH-2026-B1"
                      value={newProduct.batchNumber}
                      onChange={(e) => setNewProduct({ ...newProduct, batchNumber: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm font-mono text-ink focus:border-gold focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-medium mb-1">
                      Inspired-By / Dupe Kinship Note
                    </label>
                    <input
                      type="text"
                      placeholder='e.g. "Inspired by Roja Haute Luxe & Boadicea"'
                      value={newProduct.inspiredBy}
                      onChange={(e) => setNewProduct({ ...newProduct, inspiredBy: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    />
                  </div>

                  {/* Flacon Sizes Selector for This Product */}
                  <div className="sm:col-span-2 p-4 rounded-2xl bg-pearl border border-gold/30 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                      <div>
                        <label className="block text-xs uppercase tracking-wider text-ink font-bold">
                          Flacon Sizes for this Fragrance
                        </label>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Select sizes or write your own custom ml. Checked sizes will show on the product page.
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => {
                            setNewProduct({
                              ...newProduct,
                              availableSizes: ["6ml", "12ml"],
                            });
                          }}
                          className="px-2 py-0.5 rounded-full border border-border bg-background text-[10px] text-muted-foreground hover:text-ink cursor-pointer"
                        >
                          Attars (6ml, 12ml)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNewProduct({
                              ...newProduct,
                              availableSizes: ["50ml", "100ml"],
                            });
                          }}
                          className="px-2 py-0.5 rounded-full border border-border bg-background text-[10px] text-muted-foreground hover:text-ink cursor-pointer"
                        >
                          Sprays (50ml, 100ml)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNewProduct({
                              ...newProduct,
                              availableSizes: displaySizesForNew.filter(s => s.isEnabled).map(s => s.label),
                            });
                          }}
                          className="px-2 py-0.5 rounded-full border border-border bg-background text-[10px] text-muted-foreground hover:text-ink cursor-pointer"
                        >
                          All Active Sizes
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNewProduct({
                              ...newProduct,
                              availableSizes: [],
                            });
                          }}
                          className="px-2 py-0.5 rounded-full border border-border bg-background text-[10px] text-muted-foreground hover:text-ink cursor-pointer"
                        >
                          None (Single Size)
                        </button>
                      </div>
                    </div>

                    {/* Write Custom ML Input + Quick Add Buttons */}
                    <div className="bg-card/90 p-3 rounded-xl border border-gold/40 space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-gold-deep uppercase tracking-wider flex items-center gap-1.5">
                          <Plus className="size-3.5" />
                          Write Custom ML / Add Size
                        </label>
                        <span className="text-[10px] text-muted-foreground">e.g. 100ml, 30ml, 10ml, 3ml</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder='Type custom size (e.g. "100ml", "30ml", "3ml")...'
                          value={newCustomMlInput}
                          onChange={(e) => setNewCustomMlInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleAddNewCustomMl();
                            }
                          }}
                          className="flex-1 px-3 py-1.5 rounded-xl border border-border bg-background text-xs font-semibold text-ink placeholder:text-muted-foreground/60 focus:border-gold focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddNewCustomMl()}
                          className="px-3.5 py-1.5 rounded-xl bg-gold/20 text-gold-deep border border-gold hover:bg-gold hover:text-ink text-xs font-bold shrink-0 transition-all cursor-pointer flex items-center gap-1"
                        >
                          <Plus className="size-3.5" />
                          Add ML
                        </button>
                      </div>

                      {/* Quick Presets Pills */}
                      <div className="flex items-center gap-1 flex-wrap pt-0.5">
                        <span className="text-[10px] text-muted-foreground font-medium mr-1">Quick Add:</span>
                        {["3ml", "6ml", "10ml", "12ml", "30ml", "50ml", "100ml", "200ml"].map((quickMl) => {
                          const isAlreadyAdded = (newProduct.availableSizes || []).includes(quickMl);
                          return (
                            <button
                              key={quickMl}
                              type="button"
                              onClick={() => handleAddNewCustomMl(quickMl)}
                              className={`px-2 py-0.5 rounded-full border text-[10px] transition-colors cursor-pointer ${
                                isAlreadyAdded
                                  ? "bg-gold/15 text-gold-deep border-gold/40 font-semibold"
                                  : "border-border bg-background text-muted-foreground hover:text-ink hover:border-gold"
                              }`}
                            >
                              {isAlreadyAdded ? `✓ ${quickMl}` : `+ ${quickMl}`}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Active Size Checkboxes Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                      {displaySizesForNew.map((size) => {
                        const isChecked = newProduct.availableSizes 
                          ? newProduct.availableSizes.includes(size.label) || newProduct.availableSizes.includes(size.id)
                          : size.isEnabled;

                        return (
                          <div
                            key={size.id}
                            className={`p-2.5 rounded-xl border flex items-center justify-between gap-1.5 transition-all ${
                              isChecked
                                ? "border-gold bg-card shadow-xs ring-1 ring-gold/40"
                                : "border-border bg-background/50 opacity-60"
                            }`}
                          >
                            <label className="flex items-center gap-2 cursor-pointer min-w-0 flex-1">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => {
                                  const current = newProduct.availableSizes || displaySizesForNew.filter(s => s.isEnabled).map(s => s.label);
                                  const next = e.target.checked
                                    ? [...current, size.label]
                                    : current.filter((l) => l !== size.label && l !== size.id);
                                  setNewProduct({ ...newProduct, availableSizes: next });
                                }}
                                className="size-4 accent-gold cursor-pointer shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="font-serif text-xs font-bold text-ink truncate">{size.label}</p>
                                <p className="text-[10px] text-muted-foreground truncate">{size.sub}</p>
                              </div>
                            </label>

                            <button
                              type="button"
                              onClick={() => handleRemoveNewSizeOption(size.label)}
                              title={`Remove ${size.label}`}
                              className="text-muted-foreground/60 hover:text-destructive p-1 rounded-md transition-colors cursor-pointer shrink-0"
                            >
                              <X className="size-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {/* Direct Comma-Separated Text Input */}
                    <div className="pt-2 border-t border-border/40">
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
                          Directly Edit All Sizes (Text):
                        </label>
                        <span className="text-[10px] text-muted-foreground">Comma-separated</span>
                      </div>
                      <input
                        type="text"
                        value={(newProduct.availableSizes || []).join(", ")}
                        onChange={(e) => {
                          const parsed = e.target.value
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean);
                          setNewProduct({ ...newProduct, availableSizes: parsed });
                        }}
                        placeholder="e.g. 6ml, 12ml, 50ml, 100ml"
                        className="w-full px-3 py-1.5 rounded-xl border border-border bg-background text-xs font-mono text-ink focus:border-gold focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-4 flex justify-end gap-3 border-t border-border">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-5 py-2.5 rounded-full border border-border text-xs uppercase tracking-wider text-muted-foreground hover:text-ink"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn-gold btn-gold-hover px-6 py-2.5 rounded-full text-xs uppercase tracking-widest font-semibold"
                  >
                    Publish Item
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Edit Existing Product & Volume */}
        {editingProduct && (
          <div className="fixed inset-0 z-50 bg-ink/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-card border border-gold/40 rounded-3xl p-6 sm:p-8 max-w-2xl w-full max-h-[90vh] overflow-y-auto space-y-6 shadow-2xl">
              <div className="flex items-center justify-between pb-4 border-b border-border">
                <div>
                  <span className="text-[10px] uppercase tracking-[0.2em] text-gold-deep font-semibold">Fragrance Specs & Volume</span>
                  <h3 className="font-serif text-2xl text-ink font-bold">Edit {editingProduct.name}</h3>
                </div>
                <button
                  onClick={() => setEditingProduct(null)}
                  className="text-muted-foreground hover:text-ink text-sm font-semibold p-1"
                >
                  ✕
                </button>
              </div>

              <form
                noValidate
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!editingProduct.name?.trim()) {
                    toast.error("Please enter a product title.");
                    return;
                  }
                  if (!editingProduct.price || Number(editingProduct.price) <= 0) {
                    toast.error("Please enter a valid fragrance price in PKR.");
                    return;
                  }
                  if (!editingProduct.volume?.trim()) {
                    toast.error("Please specify a bottle volume & format (e.g. 12ml Pure Attar).");
                    return;
                  }

                  setIsSavingProduct(true);
                  const toastId = toast.loading(`Saving "${editingProduct.name}" to Supabase database...`);
                  try {
                    const baseEditImages = (editingProduct.images && editingProduct.images.length > 0)
                      ? editingProduct.images
                      : [editingProduct.image || "/product-box.jpg"];
                    const finalEditImages = editGalleryUrlInput.trim() && baseEditImages.length < 5
                      ? [...(baseEditImages.length === 1 && baseEditImages[0] === "/product-box.jpg" ? [] : baseEditImages), editGalleryUrlInput.trim()]
                      : baseEditImages;

                    const res = await updateProduct(editingProduct.id, {
                      name: editingProduct.name.trim(),
                      price: Number(editingProduct.price),
                      category: editingProduct.category,
                      volume: editingProduct.volume.trim(),
                      stock: Number(editingProduct.stock || 0),
                      notes: editingProduct.notes || "",
                      topNotes: editingProduct.topNotes,
                      heartNotes: editingProduct.heartNotes,
                      baseNotes: editingProduct.baseNotes,
                      tagline: editingProduct.tagline || "",
                      description: editingProduct.description || "",
                      image: finalEditImages[0] || "/product-box.jpg",
                      images: finalEditImages,
                      isFeatured: Boolean(editingProduct.isFeatured),
                      gender: editingProduct.gender || "Unisex",
                      longevityHours: Number(editingProduct.longevityHours || 18),
                      sillageRating: editingProduct.sillageRating || "Strong",
                      fragranceFamily: editingProduct.fragranceFamily || "Woody Oud",
                      inspiredBy: editingProduct.inspiredBy || undefined,
                      samplePrice: Number(editingProduct.samplePrice || 650),
                      batchNumber: editingProduct.batchNumber || "MSH-2026-B1",
                      availableSizes: editingProduct.availableSizes,
                    });
                    if (res.success) {
                      toast.success(`✓ "${editingProduct.name}" (${finalEditImages.length} photo${finalEditImages.length === 1 ? "" : "s"}) saved to Supabase database!`, { id: toastId });
                      setEditGalleryUrlInput("");
                      setEditingProduct(null);
                      await refreshDataFromServer(true);
                    } else {
                      toast.error(res.error || "Failed to update product in Supabase database.", { id: toastId });
                    }
                  } catch (err: any) {
                    toast.error(err?.message || "Network exception saving product to database.", { id: toastId });
                  } finally {
                    setIsSavingProduct(false);
                  }
                }}
                className="space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Product Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={editingProduct.name}
                      onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Price in PKR *
                    </label>
                    <input
                      type="number"
                      required
                      min={100}
                      value={editingProduct.price}
                      onChange={(e) => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Category
                    </label>
                    <select
                      value={editingProduct.category}
                      onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none font-medium"
                    >
                      {categories.filter((c) => c !== "All").map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  {/* BOTTLE VOLUME EDITING FIELD */}
                  <div className="bg-pearl/60 p-3.5 rounded-2xl border border-gold/40">
                    <label className="block text-[11px] uppercase tracking-wider text-gold-deep font-bold mb-1">
                      Bottle Volume & Format *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 12ml Pure Attar"
                      value={editingProduct.volume}
                      onChange={(e) => setEditingProduct({ ...editingProduct, volume: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-gold bg-background text-sm font-semibold text-ink focus:outline-none"
                    />
                    {/* Quick Selection Presets */}
                    <p className="text-[10px] text-muted-foreground mt-1.5 mb-1">Quick Presets:</p>
                    <div className="flex flex-wrap gap-1">
                      {["6ml Pocket Attar", "12ml Pure Attar", "50ml Extrait De Parfum", "100ml Extrait", "30ml Concentrated Oil"].map((vol) => (
                        <button
                          key={vol}
                          type="button"
                          onClick={() => setEditingProduct({ ...editingProduct, volume: vol })}
                          className={`text-[10px] px-2.5 py-0.5 rounded-full border transition-all ${
                            editingProduct.volume === vol
                              ? "bg-gold text-ink font-bold border-gold"
                              : "border-border hover:border-gold text-muted-foreground bg-background"
                          }`}
                        >
                          {vol}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Stock In Hand
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editingProduct.stock}
                      onChange={(e) => setEditingProduct({ ...editingProduct, stock: Number(e.target.value) })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    />
                  </div>

                  {/* MULTI-IMAGE GALLERY MANAGER (Up to 5 Photos) */}
                  <ProductGalleryManager
                    images={editingProduct.images || [editingProduct.image || "/product-box.jpg"]}
                    onChange={(imgs) => setEditingProduct({ ...editingProduct, images: imgs, image: imgs[0] || "/product-box.jpg" })}
                    urlInput={editGalleryUrlInput}
                    setUrlInput={setEditGalleryUrlInput}
                  />

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Olfactory Notes
                    </label>
                    <input
                      type="text"
                      value={editingProduct.notes}
                      onChange={(e) => setEditingProduct({ ...editingProduct, notes: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Tagline
                    </label>
                    <input
                      type="text"
                      value={editingProduct.tagline || ""}
                      onChange={(e) => setEditingProduct({ ...editingProduct, tagline: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    />
                  </div>

                  {/* SENSORY & INTELLIGENCE INPUTS */}
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Gender Target
                    </label>
                    <select
                      value={editingProduct.gender || "Unisex"}
                      onChange={(e) => setEditingProduct({ ...editingProduct, gender: e.target.value as any })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    >
                      <option value="Unisex">Unisex (Haute Parfumerie)</option>
                      <option value="Men">Men (Pour Homme)</option>
                      <option value="Women">Women (Pour Femme)</option>
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] uppercase tracking-wider text-ink font-bold">
                        Fragrance Family
                      </label>
                      <span className="text-[10px] text-muted-foreground">Editable Text</span>
                    </div>
                    <input
                      type="text"
                      list="fragrance-family-suggestions-edit"
                      placeholder="e.g. Woody Oud, Floral Taif, Gourmand Vanilla..."
                      value={editingProduct.fragranceFamily || ""}
                      onChange={(e) => setEditingProduct({ ...editingProduct, fragranceFamily: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    />
                    <datalist id="fragrance-family-suggestions-edit">
                      <option value="Woody Oud" />
                      <option value="Floral Amber" />
                      <option value="Fresh Citrus" />
                      <option value="Oriental Spice" />
                      <option value="Leather Smoke" />
                      <option value="Gourmand Vanilla" />
                      <option value="Aquatic Fresh" />
                      <option value="Chypre Floral" />
                    </datalist>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {["Woody Oud", "Floral Amber", "Fresh Citrus", "Oriental Spice", "Leather Smoke", "Gourmand"].map((fam) => (
                        <button
                          key={fam}
                          type="button"
                          onClick={() => setEditingProduct({ ...editingProduct, fragranceFamily: fam })}
                          className={`text-[10px] px-2 py-0.5 rounded-full border transition-colors cursor-pointer ${
                            editingProduct.fragranceFamily === fam
                              ? "bg-gold/20 border-gold text-gold-deep font-bold"
                              : "border-border bg-pearl/40 text-muted-foreground hover:text-ink"
                          }`}
                        >
                          {fam}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Longevity on Skin (Hours)
                    </label>
                    <input
                      type="number"
                      min={6}
                      max={48}
                      value={editingProduct.longevityHours || 18}
                      onChange={(e) => setEditingProduct({ ...editingProduct, longevityHours: Number(e.target.value) })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Sillage & Projection
                    </label>
                    <select
                      value={editingProduct.sillageRating || "Strong"}
                      onChange={(e) => setEditingProduct({ ...editingProduct, sillageRating: e.target.value as any })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    >
                      <option value="Strong">Strong (Heavy Room Presence)</option>
                      <option value="Enormous">Enormous (Beast Mode Trail)</option>
                      <option value="Moderate">Moderate (Intimate Aura)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Batch / Lot Number
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. MSH-2026-B1"
                      value={editingProduct.batchNumber || "MSH-2026-B1"}
                      onChange={(e) => setEditingProduct({ ...editingProduct, batchNumber: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm font-mono text-ink focus:border-gold focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Inspired-By / Dupe Kinship Note
                    </label>
                    <input
                      type="text"
                      placeholder='e.g. "Inspired by Roja Haute Luxe & Boadicea"'
                      value={editingProduct.inspiredBy || ""}
                      onChange={(e) => setEditingProduct({ ...editingProduct, inspiredBy: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    />
                  </div>

                  {/* Flacon Sizes Selector for This Product */}
                  <div className="sm:col-span-2 p-4 rounded-2xl bg-pearl border border-gold/30 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                      <div>
                        <label className="block text-xs uppercase tracking-wider text-ink font-bold">
                          Flacon Sizes for this Fragrance
                        </label>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Select sizes or write your own custom ml. Checked sizes will show on the product page.
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct({
                              ...editingProduct,
                              availableSizes: ["6ml", "12ml"],
                            });
                          }}
                          className="px-2 py-0.5 rounded-full border border-border bg-background text-[10px] text-muted-foreground hover:text-ink cursor-pointer"
                        >
                          Attars (6ml, 12ml)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct({
                              ...editingProduct,
                              availableSizes: ["50ml", "100ml"],
                            });
                          }}
                          className="px-2 py-0.5 rounded-full border border-border bg-background text-[10px] text-muted-foreground hover:text-ink cursor-pointer"
                        >
                          Sprays (50ml, 100ml)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct({
                              ...editingProduct,
                              availableSizes: displaySizesForEdit.filter(s => s.isEnabled).map(s => s.label),
                            });
                          }}
                          className="px-2 py-0.5 rounded-full border border-border bg-background text-[10px] text-muted-foreground hover:text-ink cursor-pointer"
                        >
                          All Active Sizes
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct({
                              ...editingProduct,
                              availableSizes: [],
                            });
                          }}
                          className="px-2 py-0.5 rounded-full border border-border bg-background text-[10px] text-muted-foreground hover:text-ink cursor-pointer"
                        >
                          None (Single Size)
                        </button>
                      </div>
                    </div>

                    {/* Write Custom ML Input + Quick Add Buttons */}
                    <div className="bg-card/90 p-3 rounded-xl border border-gold/40 space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-gold-deep uppercase tracking-wider flex items-center gap-1.5">
                          <Plus className="size-3.5" />
                          Write Custom ML / Add Size
                        </label>
                        <span className="text-[10px] text-muted-foreground">e.g. 100ml, 30ml, 10ml, 3ml</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder='Type custom size (e.g. "100ml", "30ml", "3ml")...'
                          value={editCustomMlInput}
                          onChange={(e) => setEditCustomMlInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleAddEditCustomMl();
                            }
                          }}
                          className="flex-1 px-3 py-1.5 rounded-xl border border-border bg-background text-xs font-semibold text-ink placeholder:text-muted-foreground/60 focus:border-gold focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddEditCustomMl()}
                          className="px-3.5 py-1.5 rounded-xl bg-gold/20 text-gold-deep border border-gold hover:bg-gold hover:text-ink text-xs font-bold shrink-0 transition-all cursor-pointer flex items-center gap-1"
                        >
                          <Plus className="size-3.5" />
                          Add ML
                        </button>
                      </div>

                      {/* Quick Presets Pills */}
                      <div className="flex items-center gap-1 flex-wrap pt-0.5">
                        <span className="text-[10px] text-muted-foreground font-medium mr-1">Quick Add:</span>
                        {["3ml", "6ml", "10ml", "12ml", "30ml", "50ml", "100ml", "200ml"].map((quickMl) => {
                          const isAlreadyAdded = (editingProduct.availableSizes || []).includes(quickMl);
                          return (
                            <button
                              key={quickMl}
                              type="button"
                              onClick={() => handleAddEditCustomMl(quickMl)}
                              className={`px-2 py-0.5 rounded-full border text-[10px] transition-colors cursor-pointer ${
                                isAlreadyAdded
                                  ? "bg-gold/15 text-gold-deep border-gold/40 font-semibold"
                                  : "border-border bg-background text-muted-foreground hover:text-ink hover:border-gold"
                              }`}
                            >
                              {isAlreadyAdded ? `✓ ${quickMl}` : `+ ${quickMl}`}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Active Size Checkboxes Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                      {displaySizesForEdit.map((size) => {
                        const isChecked = editingProduct.availableSizes 
                          ? editingProduct.availableSizes.includes(size.label) || editingProduct.availableSizes.includes(size.id)
                          : size.isEnabled;

                        return (
                          <div
                            key={size.id}
                            className={`p-2.5 rounded-xl border flex items-center justify-between gap-1.5 transition-all ${
                              isChecked
                                ? "border-gold bg-card shadow-xs ring-1 ring-gold/40"
                                : "border-border bg-background/50 opacity-60"
                            }`}
                          >
                            <label className="flex items-center gap-2 cursor-pointer min-w-0 flex-1">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => {
                                  const current = editingProduct.availableSizes || displaySizesForEdit.filter(s => s.isEnabled).map(s => s.label);
                                  const next = e.target.checked
                                    ? [...current, size.label]
                                    : current.filter((l) => l !== size.label && l !== size.id);
                                  setEditingProduct({ ...editingProduct, availableSizes: next });
                                }}
                                className="size-4 accent-gold cursor-pointer shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="font-serif text-xs font-bold text-ink truncate">{size.label}</p>
                                <p className="text-[10px] text-muted-foreground truncate">{size.sub}</p>
                              </div>
                            </label>

                            <button
                              type="button"
                              onClick={() => handleRemoveEditSizeOption(size.label)}
                              title={`Remove ${size.label}`}
                              className="text-muted-foreground/60 hover:text-destructive p-1 rounded-md transition-colors cursor-pointer shrink-0"
                            >
                              <X className="size-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {/* Direct Comma-Separated Text Input */}
                    <div className="pt-2 border-t border-border/40">
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
                          Directly Edit All Sizes (Text):
                        </label>
                        <span className="text-[10px] text-muted-foreground">Comma-separated</span>
                      </div>
                      <input
                        type="text"
                        value={(editingProduct.availableSizes || []).join(", ")}
                        onChange={(e) => {
                          const parsed = e.target.value
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean);
                          setEditingProduct({ ...editingProduct, availableSizes: parsed });
                        }}
                        placeholder="e.g. 6ml, 12ml, 50ml, 100ml"
                        className="w-full px-3 py-1.5 rounded-xl border border-border bg-background text-xs font-mono text-ink focus:border-gold focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-4 flex items-center justify-between border-t border-border">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="edit-featured"
                      checked={editingProduct.isFeatured}
                      onChange={(e) => setEditingProduct({ ...editingProduct, isFeatured: e.target.checked })}
                      className="size-4 accent-gold cursor-pointer"
                    />
                    <label htmlFor="edit-featured" className="text-xs text-ink font-medium cursor-pointer">
                      Feature on Homepage Showcase
                    </label>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingProduct(null)}
                      className="px-5 py-2.5 rounded-full border border-border text-xs uppercase tracking-wider text-muted-foreground hover:text-ink cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingProduct}
                      className="btn-gold btn-gold-hover px-6 py-2.5 rounded-full text-xs uppercase tracking-widest font-bold shadow-md cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                    >
                      <Check className="size-3.5" />
                      <span>{isSavingProduct ? "Saving to Database..." : "Save Changes to Database"}</span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Bulk CSV Product Upload */}
        {showBulkModal && (
          <div className="fixed inset-0 z-50 bg-ink/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-card border border-gold/40 rounded-3xl p-6 sm:p-8 max-w-3xl w-full max-h-[90vh] overflow-y-auto space-y-6 shadow-2xl">
              <div className="flex items-center justify-between pb-4 border-b border-border">
                <div className="flex items-center gap-2.5">
                  <UploadCloud className="size-6 text-gold-deep" />
                  <div>
                    <h3 className="font-serif text-2xl text-ink font-bold">Bulk CSV Fragrance Upload</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Paste CSV rows or load a file to import multiple attars & perfumes instantly.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowBulkModal(false)}
                  className="text-muted-foreground hover:text-ink text-sm font-semibold p-1"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-4 text-xs">
                <div className="p-4 rounded-2xl bg-pearl/60 border border-border/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-ink text-sm">Need the CSV format standard?</p>
                    <p className="text-muted-foreground text-[11px] mt-0.5">
                      Download the official template pre-formatted with sensory fields, pricing, and sample columns.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadCsvTemplate}
                    className="px-4 py-2 rounded-full bg-gold text-ink font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 shrink-0 hover:scale-[1.02] transition-transform cursor-pointer"
                  >
                    <Download className="size-3.5" />
                    Download Template
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] uppercase tracking-wider text-ink font-bold">
                    Upload .CSV File directly:
                  </label>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        const reader = new FileReader();
                        reader.onload = (event) => {
                          setBulkCsvInput((event.target?.result as string) || "");
                          toast.success(`Loaded "${file.name}" into import buffer!`);
                        };
                        reader.readAsText(file);
                      }
                    }}
                    className="w-full text-xs text-muted-foreground file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-gold file:text-ink hover:file:bg-gold/80 cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] uppercase tracking-wider text-ink font-bold">
                    Or Paste CSV Data Below:
                  </label>
                  <textarea
                    rows={8}
                    value={bulkCsvInput}
                    onChange={(e) => setBulkCsvInput(e.target.value)}
                    placeholder="Name,Price,Category,Volume,Stock,Tagline,Notes,TopNotes,HeartNotes,BaseNotes,Gender,LongevityHours,SillageRating,FragranceFamily,InspiredBy,SamplePrice&#10;Imperial Musk,15000,Attars,12ml Pure Attar,20,Royal musk,Musk · Amber,Bergamot,Taif Rose,Musk,Unisex,20,Strong,Woody Oud,,650"
                    className="w-full p-3.5 rounded-2xl border border-border bg-background text-xs font-mono text-ink focus:border-gold focus:outline-none leading-relaxed"
                  />
                </div>
              </div>

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowBulkModal(false)}
                  className="px-5 py-2.5 rounded-full border border-border text-xs uppercase tracking-wider text-muted-foreground hover:text-ink cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleProcessBulkCsv}
                  className="btn-gold btn-gold-hover px-6 py-2.5 rounded-full text-xs uppercase tracking-widest font-bold shadow-md cursor-pointer flex items-center gap-1.5"
                >
                  <UploadCloud className="size-4" />
                  Parse & Import Products
                </button>
              </div>
            </div>
          </div>
        )}

        {/* EDIT PACKAGING BOX MODAL */}
        {editingPackagingBox && (
          <div className="fixed inset-0 z-50 bg-ink/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-card border border-gold/40 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between pb-3 border-b border-border">
                <div className="flex items-center gap-2">
                  <Gift className="size-5 text-gold-deep" />
                  <h3 className="font-serif text-lg font-bold text-ink">Edit Packaging Box</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingPackagingBox(null)}
                  className="p-1 rounded-full text-muted-foreground hover:text-ink cursor-pointer"
                >
                  <X className="size-5" />
                </button>
              </div>

              <form
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!editingPackagingBox.name?.trim()) {
                    toast.error("Please enter a box title/name.");
                    return;
                  }
                  const updated = packagingBoxes.map((b) =>
                    b.id === editingPackagingBox.id ? editingPackagingBox : b
                  );
                  savePackagingBoxesList(updated);
                  toast.success(`✓ Saved packaging box "${editingPackagingBox.name}" successfully!`);
                  setEditingPackagingBox(null);
                }}
                className="space-y-4"
              >
                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                    Box Title / Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingPackagingBox.name}
                    onChange={(e) => setEditingPackagingBox({ ...editingPackagingBox, name: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none font-medium"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Packaging Category
                    </label>
                    <select
                      value={editingPackagingBox.category}
                      onChange={(e) => setEditingPackagingBox({ ...editingPackagingBox, category: e.target.value as any })}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none"
                    >
                      <option value="attar">Attar Packaging</option>
                      <option value="spray">Spray Packaging</option>
                      <option value="watch">Watch Packaging</option>
                      <option value="discovery">Discovery Packaging</option>
                      <option value="shipping">Shipping Packaging</option>
                      <option value="gift">Luxury Gift Packaging</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Stock Count
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editingPackagingBox.stock}
                      onChange={(e) => setEditingPackagingBox({ ...editingPackagingBox, stock: Math.max(0, parseInt(e.target.value) || 0) })}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs font-bold text-ink focus:border-gold focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                    Suitable For Fragrances / Items
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 12ml Crystal Flacons, 50ml Sprays, etc."
                    value={editingPackagingBox.suitableFor}
                    onChange={(e) => setEditingPackagingBox({ ...editingPackagingBox, suitableFor: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                    Material & Finish Specs
                  </label>
                  <textarea
                    rows={2}
                    placeholder="e.g. Gold-embossed navy velvet, magnetic closure..."
                    value={editingPackagingBox.material}
                    onChange={(e) => setEditingPackagingBox({ ...editingPackagingBox, material: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                    Low Supply Alert Threshold
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={editingPackagingBox.minThreshold}
                    onChange={(e) => setEditingPackagingBox({ ...editingPackagingBox, minThreshold: Math.max(1, parseInt(e.target.value) || 1) })}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none"
                  />
                  <p className="text-[10px] text-muted-foreground mt-1">
                    Box will show a "Low Supply" warning whenever stock falls at or below this number.
                  </p>
                </div>

                <div className="pt-3 flex items-center justify-between border-t border-border">
                  <button
                    type="button"
                    onClick={() => {
                      handleDeletePackagingBox(editingPackagingBox.id, editingPackagingBox.name);
                      setEditingPackagingBox(null);
                    }}
                    className="px-4 py-2 rounded-full border border-destructive/30 text-destructive hover:bg-destructive/10 text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Trash2 className="size-3.5" />
                    Delete Box
                  </button>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingPackagingBox(null)}
                      className="px-4 py-2 rounded-full border border-border text-xs text-muted-foreground hover:text-ink cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="btn-gold btn-gold-hover px-5 py-2 rounded-full text-xs font-bold uppercase tracking-wider shadow-sm cursor-pointer flex items-center gap-1.5"
                    >
                      <Check className="size-3.5" />
                      <span>Save Changes</span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ADD NEW PACKAGING BOX MODAL */}
        {showAddPackagingModal && (
          <div className="fixed inset-0 z-50 bg-ink/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-card border border-gold/40 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between pb-3 border-b border-border">
                <div className="flex items-center gap-2">
                  <Plus className="size-5 text-gold-deep" />
                  <h3 className="font-serif text-lg font-bold text-ink">Add Custom Packaging Box</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddPackagingModal(false)}
                  className="p-1 rounded-full text-muted-foreground hover:text-ink cursor-pointer"
                >
                  <X className="size-5" />
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newPackagingBox.name.trim()) {
                    toast.error("Please enter a box title");
                    return;
                  }
                  const newId = `box-custom-${Date.now()}`;
                  const created: PackagingBox = {
                    ...newPackagingBox,
                    id: newId,
                  };
                  savePackagingBoxesList([...packagingBoxes, created]);
                  toast.success(`Added "${created.name}" to packaging inventory!`);
                  setShowAddPackagingModal(false);
                  setNewPackagingBox({
                    id: "",
                    name: "",
                    category: "attar",
                    stock: 50,
                    suitableFor: "",
                    material: "",
                    minThreshold: 20,
                    image: "/product-box.jpg",
                  });
                }}
                className="space-y-4"
              >
                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                    Box Title / Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 100ml Luxury Wooden Chest"
                    value={newPackagingBox.name}
                    onChange={(e) => setNewPackagingBox({ ...newPackagingBox, name: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none font-medium"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Packaging Category
                    </label>
                    <select
                      value={newPackagingBox.category}
                      onChange={(e) => setNewPackagingBox({ ...newPackagingBox, category: e.target.value as any })}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none"
                    >
                      <option value="attar">Attar Packaging</option>
                      <option value="spray">Spray Packaging</option>
                      <option value="watch">Watch Packaging</option>
                      <option value="discovery">Discovery Packaging</option>
                      <option value="shipping">Shipping Packaging</option>
                      <option value="gift">Luxury Gift Packaging</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Initial Stock
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={newPackagingBox.stock}
                      onChange={(e) => setNewPackagingBox({ ...newPackagingBox, stock: Math.max(0, parseInt(e.target.value) || 0) })}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs font-bold text-ink focus:border-gold focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                    Suitable For Fragrances / Items
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 100ml Extrait Spray Flacons"
                    value={newPackagingBox.suitableFor}
                    onChange={(e) => setNewPackagingBox({ ...newPackagingBox, suitableFor: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                    Material & Finish Specs
                  </label>
                  <textarea
                    rows={2}
                    placeholder="e.g. Lacquered mahogany wood with gold inlay..."
                    value={newPackagingBox.material}
                    onChange={(e) => setNewPackagingBox({ ...newPackagingBox, material: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                    Low Supply Alert Threshold
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={newPackagingBox.minThreshold}
                    onChange={(e) => setNewPackagingBox({ ...newPackagingBox, minThreshold: Math.max(1, parseInt(e.target.value) || 1) })}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs text-ink focus:border-gold focus:outline-none"
                  />
                </div>

                <div className="pt-3 flex items-center justify-end gap-3 border-t border-border">
                  <button
                    type="button"
                    onClick={() => setShowAddPackagingModal(false)}
                    className="px-4 py-2 rounded-full border border-border text-xs text-muted-foreground hover:text-ink cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn-gold btn-gold-hover px-5 py-2 rounded-full text-xs font-bold uppercase tracking-wider shadow-sm cursor-pointer"
                  >
                    Add to Inventory
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* EDIT COUPON MODAL */}
        {editingCoupon && (
          <div className="fixed inset-0 z-50 bg-ink/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-card border border-gold/40 rounded-3xl p-6 sm:p-7 max-w-lg w-full shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between pb-3 border-b border-border">
                <div className="flex items-center gap-2">
                  <Percent className="size-5 text-gold-deep" />
                  <div>
                    <h3 className="font-serif text-lg font-bold text-ink">
                      Edit Privilege Voucher: <span className="font-mono text-gold-deep">{editingCoupon.code}</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground">Adjust offer type (percent vs number), discount value, or limits</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingCoupon(null)}
                  className="p-1 rounded-full text-muted-foreground hover:text-ink cursor-pointer"
                >
                  <X className="size-5" />
                </button>
              </div>

              <form onSubmit={handleSaveEditedCoupon} className="space-y-4">
                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                    Coupon Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingCoupon.code}
                    onChange={(e) => setEditingCoupon({ ...editingCoupon, code: e.target.value.toUpperCase() })}
                    className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm font-mono font-bold text-ink focus:border-gold focus:outline-none uppercase"
                  />
                </div>

                {/* Offer Option: Percent vs Number */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold">
                      Do you want to give offer in percent or in number? *
                    </label>
                    <span className="text-[10px] text-gold-deep font-semibold">
                      Selected: {editingCoupon.type === "percent" ? "Percent (%)" : editingCoupon.type === "flat" ? "Number (₨)" : "Free Delivery"}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingCoupon({ ...editingCoupon, type: "percent" })}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        editingCoupon.type === "percent"
                          ? "bg-gold/15 border-gold shadow-xs ring-1 ring-gold text-ink"
                          : "bg-background border-border/80 hover:border-gold/50 text-muted-foreground"
                      }`}
                    >
                      <div className="flex items-center justify-between w-full mb-1">
                        <span className="font-serif font-bold text-xs text-ink flex items-center gap-1">
                          <Percent className="size-3.5 text-gold-deep" />
                          In Percent (%)
                        </span>
                        {editingCoupon.type === "percent" && (
                          <span className="size-2 rounded-full bg-gold-deep shrink-0" />
                        )}
                      </div>
                      <p className="text-[10px] text-muted-foreground">e.g. 15% OFF</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setEditingCoupon({ ...editingCoupon, type: "flat" })}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        editingCoupon.type === "flat"
                          ? "bg-emerald-500/15 border-emerald-500 shadow-xs ring-1 ring-emerald-500 text-ink"
                          : "bg-background border-border/80 hover:border-emerald-500/50 text-muted-foreground"
                      }`}
                    >
                      <div className="flex items-center justify-between w-full mb-1">
                        <span className="font-serif font-bold text-xs text-ink flex items-center gap-1">
                          <Banknote className="size-3.5 text-emerald-600" />
                          In Number (₨)
                        </span>
                        {editingCoupon.type === "flat" && (
                          <span className="size-2 rounded-full bg-emerald-600 shrink-0" />
                        )}
                      </div>
                      <p className="text-[10px] text-muted-foreground">e.g. Flat ₨ 500</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setEditingCoupon({ ...editingCoupon, type: "shipping", value: 0 })}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        editingCoupon.type === "shipping"
                          ? "bg-blue-500/15 border-blue-500 shadow-xs ring-1 ring-blue-500 text-ink"
                          : "bg-background border-border/80 hover:border-blue-500/50 text-muted-foreground"
                      }`}
                    >
                      <div className="flex items-center justify-between w-full mb-1">
                        <span className="font-serif font-bold text-xs text-ink flex items-center gap-1">
                          <Truck className="size-3.5 text-blue-600" />
                          Free Delivery
                        </span>
                        {editingCoupon.type === "shipping" && (
                          <span className="size-2 rounded-full bg-blue-600 shrink-0" />
                        )}
                      </div>
                      <p className="text-[10px] text-muted-foreground">₨ 0 Shipping</p>
                    </button>
                  </div>
                </div>

                {/* Value field */}
                {editingCoupon.type === "percent" && (
                  <div className="p-3.5 rounded-2xl bg-amber-500/5 border border-amber-500/20 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] uppercase tracking-wider text-ink font-bold">
                        Discount Percentage (% OFF) *
                      </label>
                      <span className="text-[10px] text-amber-700 dark:text-gold font-semibold">
                        Deducts {editingCoupon.value || 0}% from subtotal
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        min={1}
                        max={100}
                        required
                        value={editingCoupon.value || ""}
                        onChange={(e) => setEditingCoupon({ ...editingCoupon, value: Number(e.target.value) })}
                        className="w-full pl-4 pr-10 py-2.5 rounded-xl border border-border bg-background text-sm text-ink font-bold focus:border-gold focus:outline-none"
                      />
                      <div className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-gold-deep pointer-events-none">
                        %
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 pt-1 flex-wrap">
                      <span className="text-[10px] text-muted-foreground font-medium">Quick pick:</span>
                      {[10, 15, 20, 25, 30, 50].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setEditingCoupon({ ...editingCoupon, value: pct })}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
                            editingCoupon.value === pct
                              ? "bg-amber-600 text-white border-amber-600"
                              : "bg-card border-border hover:border-gold text-muted-foreground hover:text-ink"
                          }`}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {editingCoupon.type === "flat" && (
                  <div className="p-3.5 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] uppercase tracking-wider text-ink font-bold">
                        Discount Amount in Number / PKR (₨ Flat) *
                      </label>
                      <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold">
                        Deducts flat ₨ {(editingCoupon.value || 0).toLocaleString()} from total
                      </span>
                    </div>
                    <div className="relative">
                      <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-emerald-700 pointer-events-none font-serif">
                        ₨
                      </div>
                      <input
                        type="number"
                        min={1}
                        required
                        value={editingCoupon.value || ""}
                        onChange={(e) => setEditingCoupon({ ...editingCoupon, value: Number(e.target.value) })}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink font-mono font-bold focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 pt-1 flex-wrap">
                      <span className="text-[10px] text-muted-foreground font-medium">Quick pick:</span>
                      {[250, 500, 1000, 1500, 2000].map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setEditingCoupon({ ...editingCoupon, value: val })}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
                            editingCoupon.value === val
                              ? "bg-emerald-600 text-white border-emerald-600"
                              : "bg-card border-border hover:border-emerald-500 text-muted-foreground hover:text-ink"
                          }`}
                        >
                          ₨ {val.toLocaleString()}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {editingCoupon.type === "shipping" && (
                  <div className="p-3.5 rounded-2xl bg-blue-500/10 border border-blue-500/30 flex items-center gap-3">
                    <Truck className="size-5 text-blue-600 shrink-0" />
                    <p className="text-xs text-muted-foreground">
                      This voucher automatically waives all courier shipping fees at checkout.
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Min. Order (PKR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editingCoupon.minOrder}
                      onChange={(e) => setEditingCoupon({ ...editingCoupon, minOrder: Number(e.target.value) })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                      Max Redemptions
                    </label>
                    <input
                      type="number"
                      min={1}
                      placeholder="Unlimited"
                      value={editingCoupon.maxUses || ""}
                      onChange={(e) => setEditingCoupon({ ...editingCoupon, maxUses: Number(e.target.value) || undefined })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-ink font-bold mb-1">
                    Campaign Description
                  </label>
                  <input
                    type="text"
                    value={editingCoupon.description}
                    onChange={(e) => setEditingCoupon({ ...editingCoupon, description: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm text-ink focus:border-gold focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-between p-3 rounded-2xl bg-pearl border border-border">
                  <div>
                    <span className="text-xs font-bold text-ink block">Voucher Active Status</span>
                    <span className="text-[10px] text-muted-foreground">Toggle whether customers can use this code right now</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingCoupon({ ...editingCoupon, isActive: !editingCoupon.isActive })}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                      editingCoupon.isActive
                        ? "bg-emerald-500/15 text-emerald-700 border-emerald-500/30"
                        : "bg-muted text-muted-foreground border-border"
                    }`}
                  >
                    {editingCoupon.isActive ? "● Active on Store" : "○ Disabled"}
                  </button>
                </div>

                <div className="pt-3 flex items-center justify-between border-t border-border">
                  <button
                    type="button"
                    onClick={async () => {
                      const toastId = toast.loading(`Deleting coupon ${editingCoupon.code}...`);
                      const res = await deleteCoupon(editingCoupon.id);
                      if (!res.success) {
                        toast.error(res.error || "Could not delete coupon from database.", { id: toastId });
                        return;
                      }
                      toast.success(`Your changes are saved! Deleted coupon ${editingCoupon.code}.`, { id: toastId });
                      setEditingCoupon(null);
                    }}
                    className="px-4 py-2 rounded-full border border-destructive/30 text-destructive hover:bg-destructive/10 text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Trash2 className="size-3.5" />
                    Delete
                  </button>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingCoupon(null)}
                      className="px-4 py-2 rounded-full border border-border text-xs text-muted-foreground hover:text-ink cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="btn-gold btn-gold-hover px-5 py-2 rounded-full text-xs font-bold uppercase tracking-wider shadow-sm cursor-pointer flex items-center gap-1.5"
                    >
                      <Check className="size-3.5" />
                      <span>Save Changes</span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Stylized Luxury Confirmation Modal */}
        {confirmModal && confirmModal.isOpen && (
          <div 
            className="fixed inset-0 z-[120] bg-ink/75 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
            onClick={() => setConfirmModal(null)}
          >
            <div 
              className="bg-card border border-gold/40 rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl relative overflow-hidden animate-in zoom-in-95 duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Subtle luxury glow accent */}
              <div className="absolute -top-16 -right-16 size-36 bg-gold/10 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute -bottom-16 -left-16 size-36 bg-gold/5 rounded-full blur-3xl pointer-events-none" />

              <div className="flex flex-col items-center text-center space-y-4">
                {/* Glowing Icon Badge */}
                <div className={`size-14 rounded-2xl flex items-center justify-center border shadow-inner ${
                  confirmModal.isDestructive 
                    ? "bg-destructive/10 text-destructive border-destructive/20" 
                    : "bg-gold/15 text-gold border-gold/30"
                }`}>
                  {confirmModal.icon === "trash" ? (
                    <Trash2 className="size-6" />
                  ) : confirmModal.icon === "reset" ? (
                    <RotateCcw className="size-6" />
                  ) : (
                    <AlertTriangle className="size-6" />
                  )}
                </div>

                {/* Title & Message */}
                <div className="space-y-1.5">
                  <h3 className="font-serif text-lg font-bold text-ink">
                    {confirmModal.title}
                  </h3>
                  <p className="text-xs text-muted-foreground leading-relaxed px-2">
                    {confirmModal.message}
                  </p>
                </div>

                {/* Action Buttons */}
                <div className="pt-2 flex items-center justify-center gap-3 w-full">
                  <button
                    type="button"
                    onClick={() => setConfirmModal(null)}
                    className="flex-1 py-2.5 px-4 rounded-full border border-border text-xs font-semibold text-muted-foreground hover:text-ink hover:border-ink/30 transition-colors cursor-pointer"
                  >
                    {confirmModal.cancelText || "Cancel"}
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      const action = confirmModal.onConfirm;
                      setConfirmModal(null);
                      await action();
                    }}
                    className={`flex-1 py-2.5 px-4 rounded-full text-xs font-bold uppercase tracking-wider transition-all shadow-md cursor-pointer ${
                      confirmModal.isDestructive
                        ? "bg-destructive text-destructive-foreground hover:bg-destructive/90 shadow-destructive/20"
                        : "btn-gold btn-gold-hover shadow-gold/20"
                    }`}
                  >
                    {confirmModal.confirmText || "Confirm"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

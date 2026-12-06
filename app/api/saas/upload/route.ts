import { NextRequest, NextResponse } from "next/server";
import { currentSaasUser, hasSaasPermission } from "@/lib/saas-auth";
import { uploadImageToCloudinary } from "@/lib/cloudinary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

const fail = (status: number, error: string) =>
  NextResponse.json({ error }, { status, headers: { "cache-control": "no-store" } });

export async function POST(request: NextRequest) {
  try {
    const user = await currentSaasUser();
    if (!user) return fail(401, "Sign in to your business account.");

    const form = await request.formData();
    const storeIdRaw = form.get("storeId");
    const storeId = typeof storeIdRaw === "string" ? Number(storeIdRaw) : NaN;
    const purpose = form.get("purpose");
    if (
      !Number.isSafeInteger(storeId) ||
      storeId < 1 ||
      !user.stores.some((store) => store.id === storeId)
    ) {
      return fail(403, "Choose one of your active stores.");
    }
    if (purpose !== null && purpose !== "storefront") {
      return fail(400, "Choose a valid image upload purpose.");
    }
    const canUpload = purpose === "storefront"
      ? hasSaasPermission(user, "stores.manage", storeId)
      : hasSaasPermission(user, "catalog.manage", storeId) ||
        hasSaasPermission(user, "stores.manage", storeId);
    if (!canUpload) {
      return fail(403, purpose === "storefront"
        ? "You do not have permission to upload storefront images."
        : "You do not have permission to upload product images.");
    }

    const file = form.get("file");
    if (!(file instanceof File)) return fail(400, "Choose an image file to upload.");
    if (!ALLOWED_TYPES.has(file.type)) {
      return fail(400, "Only JPEG, PNG, WebP, GIF, or AVIF images are allowed.");
    }
    if (file.size <= 0 || file.size > MAX_BYTES) {
      return fail(400, "Image must be between 1 byte and 8 MB.");
    }

    const folder = purpose === "storefront"
      ? `pos-for-shops/storefronts/${user.organization.id}/${storeId}`
      : process.env.CLOUDINARY_FOLDER?.trim() ||
        `pos-for-shops/products/${user.organization.id}/${storeId}`;

    const buffer = Buffer.from(await file.arrayBuffer());
    const uploaded = await uploadImageToCloudinary(buffer, {
      folder,
      filename: file.name,
    });

    return NextResponse.json(
      {
        url: uploaded.secureUrl,
        publicId: uploaded.publicId,
        width: uploaded.width,
        height: uploaded.height,
        format: uploaded.format,
        bytes: uploaded.bytes,
      },
      { headers: { "cache-control": "no-store" } }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload failed.";
    const status = message.includes("Cloudinary is not configured") ? 503 : 500;
    return fail(status, message);
  }
}

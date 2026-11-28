import { v2 as cloudinary } from "cloudinary";

function configured() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      "Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET."
    );
  }
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
  return cloudinary;
}

export type CloudinaryUploadResult = {
  url: string;
  secureUrl: string;
  publicId: string;
  width?: number;
  height?: number;
  format?: string;
  bytes?: number;
};

export async function uploadImageToCloudinary(
  buffer: Buffer,
  options?: {
    folder?: string;
    publicId?: string;
    filename?: string;
  }
): Promise<CloudinaryUploadResult> {
  const client = configured();
  const folder = options?.folder || process.env.CLOUDINARY_FOLDER?.trim() || "pos-for-shops/blogs";

  const result = await new Promise<{
    secure_url: string;
    url: string;
    public_id: string;
    width?: number;
    height?: number;
    format?: string;
    bytes?: number;
  }>((resolve, reject) => {
    const stream = client.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
        overwrite: true,
        unique_filename: !options?.publicId,
        public_id: options?.publicId,
        filename_override: options?.filename,
        use_filename: Boolean(options?.filename),
      },
      (error, uploaded) => {
        if (error || !uploaded) {
          reject(error || new Error("Cloudinary upload failed."));
          return;
        }
        resolve(uploaded as {
          secure_url: string;
          url: string;
          public_id: string;
          width?: number;
          height?: number;
          format?: string;
          bytes?: number;
        });
      }
    );
    stream.end(buffer);
  });

  return {
    url: result.url,
    secureUrl: result.secure_url,
    publicId: result.public_id,
    width: result.width,
    height: result.height,
    format: result.format,
    bytes: result.bytes,
  };
}

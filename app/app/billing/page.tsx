import { redirect } from "next/navigation";

export default async function SaasBillingPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string | string[] | undefined }>;
}) {
  const { checkout } = await searchParams;
  const checkoutStatus = Array.isArray(checkout) ? checkout[0] : checkout;
  const checkoutQuery = checkoutStatus === "success" || checkoutStatus === "cancelled"
    ? `?checkout=${checkoutStatus}`
    : "";

  redirect(`/app/admin/plans${checkoutQuery}`);
}

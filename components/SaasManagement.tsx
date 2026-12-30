"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { SaasUser } from "@/lib/saas-auth";
import { useSaasStoreSelection } from "@/components/SaasWorkspaceShell";
import { saasCurrencies } from "@/lib/saas-currencies";
import { splitWhatsAppPhone, whatsappCountryCodes } from "@/lib/whatsapp-phone";
import { PageContentSkeleton } from "@/components/LoadingSkeleton";
import { RichTextEditor } from "@/components/RichTextEditor";

type ManagementMode = "stores" | "team" | "settings";
export type StoreManagementSection = "details" | "locations" | "storefront" | "product-seo";
type Location = {
  id: string | number;
  name: string;
  countryCode: string;
  province: string | null;
  city: string | null;
  area: string | null;
  addressLine: string | null;
  postalCode: string | null;
  timezone: string;
  isDefault: boolean;
};
type StoreSocialLinks = {
  website: string;
  instagram: string;
  facebook: string;
  tiktok: string;
  youtube: string;
  x: string;
  linkedin: string;
  pinterest: string;
  snapchat: string;
};
type Store = {
  id: string | number;
  name: string;
  slug: string;
  business_category: string;
  category_name: string;
  default_currency: string;
  whatsapp_phone: string | null;
  status: string;
  storefront: {
    id: string | number;
    slug: string;
    published: boolean;
    publicEnabled: boolean;
    name: string | null;
    description: string | null;
    seoTitle: string | null;
    seoDescription: string | null;
    logoUrl: string | null;
    bannerUrl: string | null;
    settings: { locationIds?: Array<string | number>; socialLinks?: Partial<StoreSocialLinks> };
  } | null;
  locations: Location[];
};
type Role = { id: string | number; name: string; description: string | null; permissions: string[] };
type MemberStore = { storeId: string | number; storeName: string; roleId: string | number | null; roleName: string | null };
type Member = { id: string | number; name: string; email: string; status: string; stores: MemberStore[] };
type Permission = { key: string; description: string };
type StoreProductItem = {
  product_id: string;
  name: string;
  brand: string | null;
  category_name: string | null;
  status: string;
  public_published: boolean;
  public_slug: string | null;
  public_description: string | null;
  seo_title: string | null;
  seo_description: string | null;
  featured_image_url: string | null;
  variants_count: number;
  total_stock: number;
};
type ManagementData = {
  organization: {
    name: string;
    business_category: string;
    brand_logo_url: string | null;
    owner_email: string | null;
    owner_email_verified: boolean;
  };
  stores: Store[];
  members: Member[];
  roles: Role[];
  permissions: Permission[];
  limits: Record<string, number | null>;
  features: Record<string, boolean>;
  ownerUserId: number | null;
  categoryChoices: Array<{ name: string; business_category: string }>;
};

const categories = [
  ["general_retail", "General retail"], ["clothing", "Clothing & fashion"],
  ["electronics", "Electronics"], ["mobile", "Mobile shop & services"],
  ["pharmacy", "Pharmacy"], ["hotel", "Hotel & hospitality"], ["other", "Other"],
];

const storeSectionLinks: Array<{
  id: StoreManagementSection;
  label: string;
  icon: string;
}> = [
  { id: "details", label: "Store details", icon: "⌂" },
  { id: "locations", label: "Locations", icon: "⌖" },
  { id: "storefront", label: "Public storefront", icon: "▣" },
  { id: "product-seo", label: "Product SEO", icon: "▤" },
];

const blankLocation = () => ({
  name: "Main location",
  countryCode: "US",
  province: "",
  city: "",
  area: "",
  addressLine: "",
  postalCode: "",
  timezone: "UTC",
});

export function SaasManagement({
  user,
  mode,
  storeSection = "details",
}: {
  user: SaasUser;
  mode: ManagementMode;
  storeSection?: StoreManagementSection;
}) {
  const { selectedStoreId: globalStoreId, setSelectedStoreId } = useSaasStoreSelection(user.stores[0]?.id ?? 0);
  const initialStoreCurrency = user.stores.find((store) => store.id === globalStoreId)?.default_currency
    ?? user.organization.default_currency;
  const [data, setData] = useState<ManagementData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [selectedStoreId, setSelectedStoreIdLocal] = useState(String(globalStoreId || user.stores[0]?.id || ""));
  const [storeForm, setStoreForm] = useState({
    name: "",
    category: user.organization.business_category,
    categoryName: "",
    currency: user.organization.default_currency,
    status: "active",
    whatsappCountryCode: "",
    whatsappNumber: "",
  });
  const [createStoreForm, setCreateStoreForm] = useState({ name: "", category: user.organization.business_category, categoryName: "", currency: initialStoreCurrency });
  const [firstLocation, setFirstLocation] = useState(blankLocation());
  const [locationForm, setLocationForm] = useState(blankLocation());
  const [newLocationForm, setNewLocationForm] = useState(() => ({ ...blankLocation(), name: "" }));
  const [editingLocationId, setEditingLocationId] = useState("");
  const [memberForm, setMemberForm] = useState({
    email: "",
    storeId: String(user.stores[0]?.id ?? ""),
    storeIds: [] as string[],
    roleId: "",
  });
  const [memberAssignmentSelections, setMemberAssignmentSelections] = useState<
    Record<string, { storeId: string; roleId: string }>
  >({});
  const [roleForm, setRoleForm] = useState({ name: "", description: "", permissions: [] as string[] });
  const [editingRoleId, setEditingRoleId] = useState("");
  const [organizationForm, setOrganizationForm] = useState({
    name: user.organization.name,
    category: user.organization.business_category,
    brandLogoUrl: user.organization.brand_logo_url ?? "",
  });
  const [ownerEmailDraft, setOwnerEmailDraft] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [storefrontForm, setStorefrontForm] = useState({
    slug: "", published: false, locationIds: [] as string[],
    name: "", description: "", seoTitle: "", seoDescription: "", logoUrl: "", bannerUrl: "",
    socialLinks: {
      website: "", instagram: "", facebook: "", tiktok: "", youtube: "",
      x: "", linkedin: "", pinterest: "", snapchat: "",
    } satisfies StoreSocialLinks,
  });
  const [storefrontImageUploading, setStorefrontImageUploading] = useState<"logo" | "banner" | null>(null);
  const [storeProducts, setStoreProducts] = useState<StoreProductItem[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [productSearch, setProductSearch] = useState("");
  const [productFilter, setProductFilter] = useState<"all" | "public" | "private">("all");
  const [editingProductSeoId, setEditingProductSeoId] = useState<string | null>(null);
  const [productSeoForm, setProductSeoForm] = useState({
    publicSlug: "",
    seoTitle: "",
    seoDescription: "",
    featuredImageUrl: "",
    publicDescription: "",
  });

  const selectedStore = data?.stores.find((store) => String(store.id) === selectedStoreId) ?? null;
  const canManageTeam = user.organizationPermissions.includes("team.manage");
  const canManageOrganization = user.organizationPermissions.includes("stores.manage");
  const accessibleStore = user.stores.find((store) => String(store.id) === selectedStoreId);
  const canManageSelectedStore = canManageOrganization || Boolean(accessibleStore?.permissions.includes("stores.manage"));
  const storeLimit = data?.limits.stores;
  const locationLimit = data?.limits.locations;
  const memberLimit = data?.limits.members;
  const storeLimitReached = data !== null && storeLimit !== null &&
    (storeLimit === undefined || data.stores.length >= storeLimit);
  const locationLimitReached = data !== null && canManageOrganization && locationLimit !== null &&
    (locationLimit === undefined || data.stores.reduce((total, store) => total + store.locations.length, 0) >= locationLimit);
  const activeMemberCount = data?.members.filter((member) =>
    member.status === "active" || member.status === "invited"
  ).length ?? 0;
  const roleOptionsForStores = (storeIds: number[]) => data?.roles.filter((role) =>
    role.name.toLowerCase() !== "owner" &&
    role.permissions.every((permission) =>
      user.organizationPermissions.includes(permission) ||
      (storeIds.length > 0 && storeIds.every((storeId) =>
        user.stores.some((store) => store.id === storeId && store.permissions.includes(permission))
      ))
    )
  ) ?? [];
  const assignableRoles = roleOptionsForStores([]);
  const memberRoleStoreIds = memberForm.storeIds.length
    ? memberForm.storeIds.map(Number)
    : memberForm.storeId ? [Number(memberForm.storeId)] : [];
  const memberAssignableRoles = roleOptionsForStores(memberRoleStoreIds);
  const memberLimitReached = memberLimit !== null &&
    (memberLimit === undefined || activeMemberCount >= memberLimit);
  const categoryLabel = (category: string) => categories.find(([key]) => key === category)?.[1] ?? category;

  const loadStoreProducts = useCallback(async (storeId: string) => {
    if (!storeId) return;
    setLoadingProducts(true);
    try {
      const response = await fetch(`/api/saas/catalog?storeId=${storeId}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load products.");
      const list: StoreProductItem[] = [];
      const seen = new Set<string>();
      for (const row of result.products ?? []) {
        const id = String(row.product_id);
        if (!seen.has(id)) {
          seen.add(id);
          const variants = (result.products ?? []).filter((p: { product_id: string | number }) => String(p.product_id) === id);
          const totalStock = variants.reduce((sum: number, v: { stock_quantity: string | number }) => sum + (Number(v.stock_quantity) || 0), 0);
          list.push({
            product_id: id,
            name: String(row.name),
            brand: typeof row.brand === "string" ? row.brand : null,
            category_name: typeof row.category_name === "string" ? row.category_name : null,
            status: String(row.status),
            public_published: row.public_published === true,
            public_slug: typeof row.public_slug === "string" ? row.public_slug : null,
            public_description: typeof row.public_description === "string" ? row.public_description : null,
            seo_title: typeof row.seo_title === "string" ? row.seo_title : null,
            seo_description: typeof row.seo_description === "string" ? row.seo_description : null,
            featured_image_url: typeof row.featured_image_url === "string"
              ? row.featured_image_url
              : Array.isArray(row.product_images) && typeof row.product_images[0] === "string"
                ? row.product_images[0]
                : null,
            variants_count: variants.length,
            total_stock: totalStock,
          });
        }
      }
      setStoreProducts(list);
    } catch {
      setStoreProducts([]);
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  useEffect(() => {
    if (selectedStoreId && mode === "stores") {
      void loadStoreProducts(selectedStoreId);
    }
  }, [selectedStoreId, mode, loadStoreProducts]);

  async function toggleProductVisibility(product: StoreProductItem) {
    if (!selectedStore) return;
    setBusy(true);
    setError("");
    setNotice("");
    const newStatus = !product.public_published;
    try {
      const response = await fetch("/api/saas/catalog", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "product.public.update",
          storeId: Number(selectedStore.id),
          productId: Number(product.product_id),
          publicPublished: newStatus,
          publicSlug: product.public_slug || "",
          seoTitle: product.seo_title || "",
          seoDescription: product.seo_description || "",
          featuredImageUrl: product.featured_image_url || "",
          publicDescription: product.public_description || "",
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update product visibility.");
      setNotice(`"${product.name}" is now ${newStatus ? "Public (Live on storefront)" : "Private (Hidden)"}.`);
      setStoreProducts((prev) =>
        prev.map((item) =>
          item.product_id === product.product_id
            ? { ...item, public_published: newStatus, public_slug: result.publicSlug || item.public_slug }
            : item
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update product visibility.");
    } finally {
      setBusy(false);
    }
  }

  async function batchToggleVisibility(makePublic: boolean) {
    if (!selectedStore) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/saas/catalog", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "product.public.batch",
          storeId: Number(selectedStore.id),
          publicPublished: makePublic,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update products.");
      setNotice(result.message || (makePublic ? "All products are now public." : "All products are now private."));
      await loadStoreProducts(String(selectedStore.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update products.");
    } finally {
      setBusy(false);
    }
  }

  async function saveProductSeo(productId: string) {
    if (!selectedStore) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const product = storeProducts.find((p) => p.product_id === productId);
      const response = await fetch("/api/saas/catalog", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "product.public.update",
          storeId: Number(selectedStore.id),
          productId: Number(productId),
          publicPublished: product?.public_published ?? true,
          ...productSeoForm,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save product SEO settings.");
      setNotice("Product storefront & SEO settings saved.");
      setEditingProductSeoId(null);
      await loadStoreProducts(String(selectedStore.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save product SEO settings.");
    } finally {
      setBusy(false);
    }
  }

  const filteredProducts = useMemo(() => {
    return storeProducts.filter((product) => {
      if (productFilter === "public" && !product.public_published) return false;
      if (productFilter === "private" && product.public_published) return false;
      if (productSearch.trim()) {
        const query = productSearch.toLowerCase();
        const matchesName = product.name.toLowerCase().includes(query);
        const matchesBrand = Boolean(product.brand?.toLowerCase().includes(query));
        const matchesCategory = Boolean(product.category_name?.toLowerCase().includes(query));
        if (!matchesName && !matchesBrand && !matchesCategory) return false;
      }
      return true;
    });
  }, [storeProducts, productFilter, productSearch]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/saas/manage", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load management settings.");
      const management = result as ManagementData;
      setData(management);
      setOrganizationForm({
        name: management.organization.name,
        category: management.organization.business_category,
        brandLogoUrl: management.organization.brand_logo_url ?? "",
      });
      if (!selectedStoreId && management.stores[0]) setSelectedStoreIdLocal(String(management.stores[0].id));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load management settings.");
    } finally {
      setLoading(false);
    }
  }, [selectedStoreId]);

  useEffect(() => { void loadData(); }, [loadData]);

  useEffect(() => {
    if (!selectedStore) return;
    setStoreForm({
      name: selectedStore.name,
      category: selectedStore.business_category,
      categoryName: selectedStore.category_name ?? "",
      currency: selectedStore.default_currency,
      status: selectedStore.status,
      ...splitWhatsAppPhone(selectedStore.whatsapp_phone),
    });
    setStorefrontForm({
      slug: selectedStore.storefront?.slug ?? `${selectedStore.slug}-shop`,
      published: selectedStore.storefront?.published ?? false,
      name: selectedStore.storefront?.name ?? selectedStore.name,
      description: selectedStore.storefront?.description ?? "",
      seoTitle: selectedStore.storefront?.seoTitle ?? "",
      seoDescription: selectedStore.storefront?.seoDescription ?? "",
      logoUrl: selectedStore.storefront?.logoUrl ?? "",
      bannerUrl: selectedStore.storefront?.bannerUrl ?? "",
      socialLinks: {
        website: selectedStore.storefront?.settings.socialLinks?.website ?? "",
        instagram: selectedStore.storefront?.settings.socialLinks?.instagram ?? "",
        facebook: selectedStore.storefront?.settings.socialLinks?.facebook ?? "",
        tiktok: selectedStore.storefront?.settings.socialLinks?.tiktok ?? "",
        youtube: selectedStore.storefront?.settings.socialLinks?.youtube ?? "",
        x: selectedStore.storefront?.settings.socialLinks?.x ?? "",
        linkedin: selectedStore.storefront?.settings.socialLinks?.linkedin ?? "",
        pinterest: selectedStore.storefront?.settings.socialLinks?.pinterest ?? "",
        snapchat: selectedStore.storefront?.settings.socialLinks?.snapchat ?? "",
      },
      locationIds: (selectedStore.storefront?.settings.locationIds ?? selectedStore.locations.map((location) => location.id))
        .map(String),
    });
  }, [selectedStore]);

  async function uploadStorefrontImage(file: File | undefined, imageType: "logo" | "banner") {
    if (!file || !selectedStore) return;
    setStorefrontImageUploading(imageType);
    setError("");
    setNotice("");
    try {
      const form = new FormData();
      form.set("storeId", String(selectedStore.id));
      form.set("purpose", "storefront");
      form.set("file", file);
      const response = await fetch("/api/saas/upload", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Could not upload the storefront ${imageType}.`);
      if (typeof result.url !== "string") throw new Error("The image upload returned an invalid URL.");
      setStorefrontForm((current) => ({
        ...current,
        [imageType === "logo" ? "logoUrl" : "bannerUrl"]: result.url,
      }));
      setNotice(`Store ${imageType} uploaded. Save the storefront to publish this change.`);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : `Could not upload the storefront ${imageType}.`);
    } finally {
      setStorefrontImageUploading(null);
    }
  }

  useEffect(() => {
    if (memberAssignableRoles[0] && !memberAssignableRoles.some((role) => String(role.id) === memberForm.roleId)) {
      setMemberForm((current) => ({ ...current, roleId: String(memberAssignableRoles[0].id) }));
    }
  }, [memberAssignableRoles, memberForm.roleId]);

  async function submitAction(event: FormEvent<HTMLFormElement>, payload: Record<string, unknown>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/saas/manage", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save these settings.");
      const developmentCredentials = result.developmentCredentials;
      setNotice(
        developmentCredentials &&
        typeof developmentCredentials.email === "string" &&
        typeof developmentCredentials.password === "string"
          ? `${result.message} Sign in with ${developmentCredentials.email} and temporary password ${developmentCredentials.password}.`
          : result.message || "Changes saved."
      );
      if (payload.action === "location.create") setNewLocationForm({ ...blankLocation(), name: "" });
      if (payload.action === "location.update") setEditingLocationId("");
      await loadData();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not save these settings.");
    } finally {
      setBusy(false);
    }
  }

  async function requestOwnerEmailChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/saas/auth/email-change/request", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: ownerEmailDraft, password: ownerPassword }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not request an email change.");
      setOwnerEmailDraft("");
      setOwnerPassword("");
      setNotice(result.message || "Check the new email address for a verification link.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not request an email change.");
    } finally {
      setBusy(false);
    }
  }

  async function runTeamAction(
    action: "team.suspend" | "team.reactivate" | "team.delete" | "team.password-reset",
    member: Member
  ) {
    const prompts: Record<typeof action, string> = {
      "team.suspend": `Suspend access for ${member.name}?`,
      "team.reactivate": `Reactivate ${member.name}'s access?`,
      "team.delete": `Remove ${member.name} from this organization? Their account and access to other organizations will remain.`,
      "team.password-reset": `Send a password reset link to ${member.email}?`,
    };
    if (!window.confirm(prompts[action])) return;

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const defaultStore = data?.stores.find((store) => store.status === "active" &&
        (user.organizationPermissions.includes("stores.manage") ||
          user.stores.some((accessible) => accessible.id === store.id)) &&
        roleOptionsForStores([Number(store.id)]).length > 0);
      const defaultStoreRoles = defaultStore ? roleOptionsForStores([Number(defaultStore.id)]) : [];
      const defaultRole = defaultStoreRoles.find((role) => role.name.toLowerCase() === "viewer") ??
        defaultStoreRoles[0];
      const response = await fetch("/api/saas/manage", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action,
          userId: member.id,
          ...(action === "team.reactivate" && defaultStore && defaultRole
            ? { storeId: defaultStore.id, roleId: defaultRole.id }
            : {}),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update this team member.");
      setNotice(result.message || "Team member updated.");
      await loadData();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not update this team member.");
    } finally {
      setBusy(false);
    }
  }

  async function assignStoreToMember(
    event: FormEvent<HTMLFormElement>,
    member: Member
  ) {
    event.preventDefault();
    const selection = memberAssignmentSelections[String(member.id)];
    if (!selection?.storeId || !selection.roleId) {
      setError("Choose a store and role to assign.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/saas/manage", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "team.assign-store",
          userId: member.id,
          storeId: selection.storeId,
          roleId: selection.roleId,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not assign this store.");
      setNotice(result.message || "Store assigned.");
      setMemberAssignmentSelections((current) => ({
        ...current,
        [String(member.id)]: { ...selection, storeId: "" },
      }));
      await loadData();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not assign this store.");
    } finally {
      setBusy(false);
    }
  }

  function chooseStore(store: Store) {
    setSelectedStoreIdLocal(String(store.id));
    if (store.status === "active" && user.stores.some((item) => String(item.id) === String(store.id))) {
      setSelectedStoreId(Number(store.id));
    }
  }

  const memberCountLabel = useMemo(() => {
    const active = data?.members.filter((member) =>
      member.status === "active" || member.status === "invited"
    ).length ?? 0;
    const limit = data?.limits.members;
    return `${active}${limit === null || limit === undefined ? "" : ` / ${limit}`}`;
  }, [data?.limits.members, data?.members]);

  const storePageInfo = {
    details: ["Store details", "Manage store profiles and create new stores."],
    locations: ["Store locations", "Manage branches, addresses, and time zones."],
    storefront: ["Public storefront", "Configure your public shop and customer-facing details."],
    "product-seo": ["Product SEO", "Manage product visibility and public search details."],
  }[storeSection];
  const pageInfo = mode === "stores"
    ? storePageInfo
    : {
      team: ["Team & permissions", "Add verified accounts, assign store roles, and configure permissions."],
      settings: ["Business settings", "Manage business identity and owner access. Currency and time zone are set per store/location."],
    }[mode];

  return (
    <div className="saas-shell saas-management-page">
      <header className="saas-header">
        <div><h1>{pageInfo[0]}</h1><p>{pageInfo[1]}</p></div>
        <button className="button" type="button" onClick={() => void loadData()}>Refresh</button>
      </header>
      {notice && <div className="notice success" role="status">{notice}</div>}
      {error && <div className="notice error" role="alert">{error}</div>}
      {loading ? <PageContentSkeleton /> : data && (
        <>
          {mode === "stores" && (
            <div className="saas-management-split">
              <section className="saas-card saas-management-list">
                <div className="saas-panel-heading">
                  <strong>Store list</strong>
                  <span>{data.stores.length}{data.limits.stores === null || data.limits.stores === undefined ? "" : ` / ${data.limits.stores}`}</span>
                </div>
                <div className="saas-management-items">
                  {data.stores.map((store) => (
                    <button
                      type="button"
                      key={store.id}
                      className={`saas-management-item${selectedStoreId === String(store.id) ? " selected" : ""}`}
                      onClick={() => chooseStore(store)}
                      aria-pressed={selectedStoreId === String(store.id)}
                    >
                      {store.storefront?.logoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img className="saas-catalog-product-mark saas-catalog-product-image" src={store.storefront.logoUrl} alt="" />
                      ) : (
                        <span className="saas-catalog-product-mark">{store.name.slice(0, 1).toUpperCase()}</span>
                      )}
                      <span><strong>{store.name}</strong><small>{store.category_name || categoryLabel(store.business_category)} · {store.status}</small></span>
                    </button>
                  ))}
                  {!data.stores.length && <div className="saas-empty-state"><strong>No stores available</strong></div>}
                </div>
                <nav className="saas-store-section-nav" aria-label="Store settings">
                  <span className="saas-store-section-heading">SELECTED STORE</span>
                  {storeSectionLinks.map(({ id, label, icon }) => (
                    <Link
                      key={id}
                      href={`/app/stores?section=${id}`}
                      className={`saas-inner-nav-item${storeSection === id ? " active" : ""}`}
                      aria-current={storeSection === id ? "page" : undefined}
                    >
                      <span aria-hidden="true">{icon}</span>
                      {label}
                    </Link>
                  ))}
                </nav>
              </section>
              <section className="saas-card saas-management-detail">
                {canManageSelectedStore && selectedStore ? (
                  <>
                    <div className="saas-panel-heading"><strong>{selectedStore.name}</strong><span>{selectedStore.slug}</span></div>
                    {storeSection === "details" && (
                    <form className="saas-admin-form" onSubmit={(event) => void submitAction(event, {
                      action: "store.update", storeId: selectedStore.id, ...storeForm,
                    })}>
                      <label>Store name<input required maxLength={120} value={storeForm.name} onChange={(event) => setStoreForm({ ...storeForm, name: event.target.value })} /></label>
                      <label>Category name<input required list="store-category-choices" maxLength={120} value={storeForm.categoryName} onChange={(event) => {
                        const categoryName = event.target.value;
                        const existing = data.categoryChoices.find((choice) => choice.name === categoryName);
                        setStoreForm({ ...storeForm, categoryName, ...(existing ? { category: existing.business_category } : {}) });
                      }} placeholder="Choose or type a category" /></label>
                      <datalist id="store-category-choices">{data.categoryChoices.map((choice, i) => <option key={`${choice.name}-${i}`} value={choice.name} />)}</datalist>
                      <label>Inventory category<select value={storeForm.category} onChange={(event) => setStoreForm({ ...storeForm, category: event.target.value })}>
                        {categories.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                      </select></label>
                      <label>Store currency<select required value={storeForm.currency} onChange={(event) => setStoreForm({ ...storeForm, currency: event.target.value })}>
                        {!saasCurrencies.some(([code]) => code === storeForm.currency) && <option value={storeForm.currency}>{storeForm.currency}</option>}
                        {saasCurrencies.map(([code, currencyName]) => <option key={code} value={code}>{code} · {currencyName}</option>)}
                      </select></label>
                      <details className="saas-register-optional saas-auth-field-wide">
                        <summary>WhatsApp orders <span>(optional · {selectedStore.whatsapp_phone ? "configured" : "not set"})</span></summary>
                        <div className="saas-phone-input-row">
                          <label>
                            Country code
                            <select
                              required={Boolean(storeForm.whatsappNumber.trim())}
                              value={storeForm.whatsappCountryCode}
                              onChange={(event) => setStoreForm({ ...storeForm, whatsappCountryCode: event.target.value })}
                            >
                              <option value="">Select country code</option>
                              {whatsappCountryCodes.map(([country, code]) => (
                                <option key={`${country}-${code}`} value={code}>{country} ({code})</option>
                              ))}
                            </select>
                          </label>
                          <label>
                            WhatsApp number
                            <input
                              type="tel"
                              inputMode="tel"
                              autoComplete="tel-national"
                              maxLength={24}
                              value={storeForm.whatsappNumber}
                              onChange={(event) => setStoreForm({ ...storeForm, whatsappNumber: event.target.value })}
                              placeholder="300 1234567"
                            />
                          </label>
                        </div>
                        <small className="saas-field-hint">Customers will use this store-specific number to send order requests from the public storefront. Leave blank to turn off WhatsApp ordering.</small>
                      </details>
                      <label>Status<select value={storeForm.status} onChange={(event) => setStoreForm({ ...storeForm, status: event.target.value })}>
                        <option value="active">Active</option><option value="suspended">Suspended</option><option value="closed">Closed</option>
                      </select></label>
                      <button className="button primary" disabled={busy}>Save store</button>
                    </form>
                    )}
                    {storeSection === "locations" && <div className="saas-location-manager">
                      <div className="saas-panel-heading"><strong>Locations</strong><span>{selectedStore.locations.length}{data.limits.locations === null || data.limits.locations === undefined ? "" : ` / ${data.limits.locations}`}</span></div>
                      {selectedStore.locations.map((location) => (
                        <button
                          type="button"
                          className={`saas-location-row${editingLocationId === String(location.id) ? " selected" : ""}`}
                          key={location.id}
                          onClick={() => {
                            setEditingLocationId(String(location.id));
                            setLocationForm({
                              name: location.name, countryCode: location.countryCode, province: location.province ?? "",
                              city: location.city ?? "", area: location.area ?? "", addressLine: location.addressLine ?? "",
                              postalCode: location.postalCode ?? "", timezone: location.timezone,
                            });
                          }}
                        >
                          <span><strong>{location.name}{location.isDefault ? " · Default" : ""}</strong><small>{[location.city, location.province, location.countryCode].filter(Boolean).join(", ")}</small></span>
                          <span>Edit</span>
                        </button>
                      ))}
                      {editingLocationId && (
                        <form className="saas-admin-form saas-location-form" onSubmit={(event) => void submitAction(event, {
                          action: "location.update", storeId: selectedStore.id, locationId: editingLocationId, location: locationForm,
                        })}>
                          <label>Location name<input required value={locationForm.name} onChange={(event) => setLocationForm({ ...locationForm, name: event.target.value })} /></label>
                          <label>Country code<input required maxLength={2} value={locationForm.countryCode} onChange={(event) => setLocationForm({ ...locationForm, countryCode: event.target.value.toUpperCase() })} /></label>
                          <label>Province / state<input value={locationForm.province} onChange={(event) => setLocationForm({ ...locationForm, province: event.target.value })} /></label>
                          <label>City<input value={locationForm.city} onChange={(event) => setLocationForm({ ...locationForm, city: event.target.value })} /></label>
                          <label>Area<input value={locationForm.area} onChange={(event) => setLocationForm({ ...locationForm, area: event.target.value })} /></label>
                          <label>Address<input value={locationForm.addressLine} onChange={(event) => setLocationForm({ ...locationForm, addressLine: event.target.value })} /></label>
                          <label>Postal code<input value={locationForm.postalCode} onChange={(event) => setLocationForm({ ...locationForm, postalCode: event.target.value })} /></label>
                          <label>Time zone<input required value={locationForm.timezone} onChange={(event) => setLocationForm({ ...locationForm, timezone: event.target.value })} /></label>
                          <button className="button primary" disabled={busy}>Save location</button>
                          <button type="button" className="button" onClick={() => setEditingLocationId("")}>Cancel</button>
                        </form>
                      )}
                      {locationLimitReached && <p className="saas-plan-limit-note">Your current plan has reached its location limit.</p>}
                      <form className="saas-admin-form saas-location-form" onSubmit={(event) => void submitAction(event, {
                        action: "location.create", storeId: selectedStore.id, location: newLocationForm,
                      })}>
                        <h3>Add location</h3>
                        <label>Location name<input required value={newLocationForm.name} onChange={(event) => setNewLocationForm({ ...newLocationForm, name: event.target.value })} placeholder="e.g. Downtown branch" /></label>
                        <label>Country code<input required maxLength={2} value={newLocationForm.countryCode} onChange={(event) => setNewLocationForm({ ...newLocationForm, countryCode: event.target.value.toUpperCase() })} /></label>
                        <label>City<input value={newLocationForm.city} onChange={(event) => setNewLocationForm({ ...newLocationForm, city: event.target.value })} /></label>
                        <label>Time zone<input required value={newLocationForm.timezone} onChange={(event) => setNewLocationForm({ ...newLocationForm, timezone: event.target.value })} /></label>
                        <button className="button" disabled={busy || locationLimitReached}>Add location</button>
                      </form>
                    </div>}
                    {storeSection === "storefront" && <section className="saas-public-store-manager">
                      <div className="saas-panel-heading"><strong>Public store</strong><span>{selectedStore.storefront ? "Configured" : "Not created"}</span></div>
                      {!data.features.public_store ? (
                        <p className="saas-plan-limit-note">Public storefront creation is not included in your active plan.</p>
                      ) : (
                        <>
                          <p className="saas-public-store-note">Choose which store locations are shown to online customers. Location details are managed here with the storefront settings.</p>
                          {selectedStore.storefront && !selectedStore.storefront.publicEnabled && (
                            <p className="saas-plan-limit-note" role="status">
                              This public store has been disabled by a platform administrator. Only a Super Admin can make it visible again.
                            </p>
                          )}
                          <form className="saas-admin-form" onSubmit={(event) => void submitAction(event, {
                            action: "storefront.save",
                            storeId: selectedStore.id,
                            ...storefrontForm,
                            locationIds: storefrontForm.locationIds.map(Number),
                          })}>
                            <label>Public store address / slug<input required maxLength={60} pattern="[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*" value={storefrontForm.slug} onChange={(event) => setStorefrontForm({ ...storefrontForm, slug: event.target.value.toLowerCase() })} /></label>
                            <div className="form-grid">
                              <label>Store name<input required maxLength={120} value={storefrontForm.name} onChange={(event) => setStorefrontForm({ ...storefrontForm, name: event.target.value })} /></label>
                              <label className="saas-image-upload">Store logo
                                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" disabled={storefrontImageUploading !== null} onChange={(event) => void uploadStorefrontImage(event.target.files?.[0], "logo")} />
                                <small>Upload a JPEG, PNG, WebP, GIF, or AVIF image (up to 8 MB).</small>
                                {storefrontForm.logoUrl && <img className="saas-storefront-image-preview" src={storefrontForm.logoUrl} alt="Store logo preview" />}
                              </label>
                              <label className="saas-image-upload">Store banner
                                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" disabled={storefrontImageUploading !== null} onChange={(event) => void uploadStorefrontImage(event.target.files?.[0], "banner")} />
                                <small>Upload a JPEG, PNG, WebP, GIF, or AVIF image (up to 8 MB).</small>
                                {storefrontForm.bannerUrl && <img className="saas-storefront-image-preview" src={storefrontForm.bannerUrl} alt="Store banner preview" />}
                              </label>
                              <label>SEO title<input maxLength={70} value={storefrontForm.seoTitle} onChange={(event) => setStorefrontForm({ ...storefrontForm, seoTitle: event.target.value })} /></label>
                            </div>
                            <RichTextEditor
                              label="Store description"
                              value={storefrontForm.description}
                              onChange={(description) => setStorefrontForm((current) => ({ ...current, description }))}
                              placeholder="Describe your store and what customers can find..."
                            />
                            <label>SEO description <small>Plain text only; up to 160 characters.</small><textarea rows={3} maxLength={160} value={storefrontForm.seoDescription} onChange={(event) => setStorefrontForm({ ...storefrontForm, seoDescription: event.target.value })} /></label>
                            <fieldset className="saas-storefront-social-fields">
                              <legend>Website & social links (optional)</legend>
                              <div className="form-grid">
                                {([
                                  ["website", "Website"], ["instagram", "Instagram"], ["facebook", "Facebook"],
                                  ["tiktok", "TikTok"], ["youtube", "YouTube"], ["x", "X"],
                                  ["linkedin", "LinkedIn"], ["pinterest", "Pinterest"], ["snapchat", "Snapchat"],
                                ] as const).map(([key, label]) => (
                                  <label key={key}>{label}
                                    <input
                                      type="url"
                                      maxLength={1000}
                                      placeholder="https://"
                                      value={storefrontForm.socialLinks[key]}
                                      onChange={(event) => setStorefrontForm((current) => ({
                                        ...current,
                                        socialLinks: { ...current.socialLinks, [key]: event.target.value },
                                      }))}
                                    />
                                  </label>
                                ))}
                              </div>
                            </fieldset>
                            <fieldset className="saas-public-store-locations">
                              <legend>Public locations</legend>
                              {!selectedStore.locations.length ? <span>Add a store location before setting up public locations.</span> : selectedStore.locations.map((location) => (
                                <label key={location.id}>
                                  <input
                                    type="checkbox"
                                    checked={storefrontForm.locationIds.includes(String(location.id))}
                                    onChange={(event) => setStorefrontForm((current) => ({
                                      ...current,
                                      locationIds: event.target.checked
                                        ? [...current.locationIds, String(location.id)]
                                        : current.locationIds.filter((id) => id !== String(location.id)),
                                    }))}
                                  />
                                  <span>{location.name}<small>{[location.city, location.province, location.countryCode].filter(Boolean).join(", ")}</small></span>
                                </label>
                              ))}
                            </fieldset>
                            <label className="saas-admin-checkbox"><input type="checkbox" checked={storefrontForm.published} onChange={(event) => setStorefrontForm({ ...storefrontForm, published: event.target.checked })} />Mark storefront as published</label>
                            <button className="button primary" disabled={busy || storefrontImageUploading !== null || !selectedStore.locations.length}>{storefrontImageUploading ? "Uploading image…" : busy ? "Saving…" : selectedStore.storefront ? "Save public store" : "Create public store"}</button>
                          </form>
                          {selectedStore.storefront?.published && (
                            <p className="saas-public-store-note">
                              Public store: <a className="text-button" href={`/store/${selectedStore.storefront.slug}`} target="_blank" rel="noreferrer">Open /store/{selectedStore.storefront.slug}</a>
                            </p>
                          )}
                        </>
                      )}
                    </section>}
                    {storeSection === "product-seo" && <section className="saas-store-products-manager">
                      <div className="saas-panel-heading">
                        <strong>Store products & online visibility</strong>
                        <span>{storeProducts.length} items ({storeProducts.filter((p) => p.public_published).length} public)</span>
                      </div>
                      <div className="saas-store-products-toolbar">
                        <div className="saas-store-products-search">
                          <input
                            type="search"
                            placeholder="Search products by name or brand..."
                            value={productSearch}
                            onChange={(e) => setProductSearch(e.target.value)}
                          />
                        </div>
                        <div className="saas-store-products-filters">
                          <button
                            type="button"
                            className={productFilter === "all" ? "active" : ""}
                            onClick={() => setProductFilter("all")}
                          >
                            All ({storeProducts.length})
                          </button>
                          <button
                            type="button"
                            className={productFilter === "public" ? "active" : ""}
                            onClick={() => setProductFilter("public")}
                          >
                            Public ({storeProducts.filter((p) => p.public_published).length})
                          </button>
                          <button
                            type="button"
                            className={productFilter === "private" ? "active" : ""}
                            onClick={() => setProductFilter("private")}
                          >
                            Private ({storeProducts.filter((p) => !p.public_published).length})
                          </button>
                        </div>
                      </div>
                      {storeProducts.length > 0 && (
                        <div className="saas-store-products-batch">
                          <span>Bulk visibility toggle:</span>
                          <div style={{ display: "flex", gap: "8px" }}>
                            <button
                              type="button"
                              className="button small"
                              disabled={busy}
                              onClick={() => void batchToggleVisibility(true)}
                            >
                              Make all public
                            </button>
                            <button
                              type="button"
                              className="button small"
                              disabled={busy}
                              onClick={() => void batchToggleVisibility(false)}
                            >
                              Make all private
                            </button>
                          </div>
                        </div>
                      )}
                      {loadingProducts ? (
                        <PageContentSkeleton compact />
                      ) : filteredProducts.length === 0 ? (
                        <div className="saas-empty-state" style={{ padding: "20px" }}>
                          <strong>{storeProducts.length === 0 ? "No products in this store" : "No matching products found"}</strong>
                          <span>{storeProducts.length === 0 ? "Add products in the Catalog section to see them here." : "Try adjusting your search or filter."}</span>
                        </div>
                      ) : (
                        <div className="saas-store-products-list">
                          {filteredProducts.map((product) => (
                            <div className="saas-store-product-row" key={product.product_id}>
                              <div className="saas-store-product-header">
                                {product.featured_image_url && (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img className="saas-store-product-image" src={product.featured_image_url} alt="" />
                                )}
                                <div className="saas-store-product-info">
                                  <strong>{product.name}</strong>
                                  <small>
                                    {product.brand ? `${product.brand} · ` : ""}{product.category_name || "Uncategorized"} · {product.variants_count} {product.variants_count === 1 ? "variant" : "variants"} · Stock: {product.total_stock}
                                  </small>
                                  {product.public_published && (
                                    <small style={{ color: "#1e7e34" }}>
                                      Slug: {product.public_slug || "auto-generated"}
                                      {selectedStore.storefront?.published && (
                                        <> · <a href={`/store/${selectedStore.storefront.slug}/product/${product.public_slug || product.product_id}`} target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>View live</a></>
                                      )}
                                    </small>
                                  )}
                                </div>
                                <div className="saas-store-product-actions">
                                  <span className={product.public_published ? "saas-badge-public" : "saas-badge-private"}>
                                    {product.public_published ? "Public" : "Private"}
                                  </span>
                                  <button
                                    type="button"
                                    className={`button small ${product.public_published ? "" : "primary"}`}
                                    disabled={busy}
                                    onClick={() => void toggleProductVisibility(product)}
                                  >
                                    {product.public_published ? "Make Private" : "Make Public"}
                                  </button>
                                  <button
                                    type="button"
                                    className="button small"
                                    onClick={() => {
                                      if (editingProductSeoId === product.product_id) {
                                        setEditingProductSeoId(null);
                                      } else {
                                        setEditingProductSeoId(product.product_id);
                                        setProductSeoForm({
                                          publicSlug: product.public_slug || "",
                                          seoTitle: product.seo_title || "",
                                          seoDescription: product.seo_description || "",
                                          featuredImageUrl: product.featured_image_url || "",
                                          publicDescription: product.public_description || "",
                                        });
                                      }
                                    }}
                                  >
                                    {editingProductSeoId === product.product_id ? "Hide SEO" : "SEO & Details"}
                                  </button>
                                </div>
                              </div>
                              {editingProductSeoId === product.product_id && (
                                <div className="saas-store-product-seo-panel">
                                  <div className="form-grid">
                                    <label>
                                      Public product URL
                                      <input
                                        maxLength={120}
                                        value={productSeoForm.publicSlug}
                                        onChange={(e) => setProductSeoForm({
                                          ...productSeoForm,
                                          publicSlug: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
                                        })}
                                        placeholder="product-name"
                                      />
                                    </label>
                                    <label>
                                      Featured image URL
                                      <input
                                        type="url"
                                        maxLength={1000}
                                        value={productSeoForm.featuredImageUrl}
                                        onChange={(e) => setProductSeoForm({ ...productSeoForm, featuredImageUrl: e.target.value })}
                                        placeholder="https://..."
                                      />
                                    </label>
                                    <label>
                                      SEO title
                                      <input
                                        maxLength={70}
                                        value={productSeoForm.seoTitle}
                                        onChange={(e) => setProductSeoForm({ ...productSeoForm, seoTitle: e.target.value })}
                                      />
                                    </label>
                                  </div>
                                  <label>
                                    SEO description
                                    <textarea
                                      rows={2}
                                      maxLength={160}
                                      value={productSeoForm.seoDescription}
                                      onChange={(e) => setProductSeoForm({ ...productSeoForm, seoDescription: e.target.value })}
                                    />
                                  </label>
                                  <RichTextEditor
                                    label="Storefront product description"
                                    value={productSeoForm.publicDescription}
                                    onChange={(publicDescription) => setProductSeoForm((current) => ({
                                      ...current,
                                      publicDescription,
                                    }))}
                                    placeholder="Describe product features and useful details..."
                                  />
                                  <div style={{ display: "flex", gap: "8px" }}>
                                    <button
                                      type="button"
                                      className="button primary small"
                                      disabled={busy}
                                      onClick={() => void saveProductSeo(product.product_id)}
                                    >
                                      {busy ? "Saving…" : "Save SEO & details"}
                                    </button>
                                    <button
                                      type="button"
                                      className="button small"
                                      onClick={() => setEditingProductSeoId(null)}
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </section>}
                  </>
                ) : (
                  <div className="saas-empty-state"><strong>Select a store you can manage</strong><span>Store permissions are limited to your assigned stores.</span></div>
                )}
              </section>
              {canManageOrganization && storeSection === "details" && (
                <section className="saas-card saas-wide">
                  <h2>Create a store</h2>
                  {(storeLimitReached || locationLimitReached) && (
                    <p className="saas-plan-limit-note">
                      {storeLimitReached
                        ? "Your current plan has reached its store limit."
                        : "Your current plan has reached its location limit."}
                    </p>
                  )}
                  <form className="saas-admin-form saas-admin-form-wide" onSubmit={(event) => {
                    event.preventDefault();
                    setBusy(true);
                    setError("");
                    setNotice("");
                    void (async () => {
                      try {
                        const response = await fetch("/api/saas/manage", {
                          method: "POST", headers: { "content-type": "application/json" },
                          body: JSON.stringify({ action: "store.create", ...createStoreForm, location: firstLocation }),
                        });
                        const result = await response.json();
                        if (!response.ok) throw new Error(result.error || "Could not create store.");
                        setNotice(result.message);
                        setCreateStoreForm({ name: "", category: user.organization.business_category, categoryName: "", currency: initialStoreCurrency });
                        setFirstLocation(blankLocation());
                        window.localStorage.setItem("saas-selected-store", String(result.storeId));
                        window.location.assign("/app/stores");
                      } catch (requestError) {
                        setError(requestError instanceof Error ? requestError.message : "Could not create store.");
                      } finally { setBusy(false); }
                    })();
                  }}>
                    <label>Store name<input required maxLength={120} value={createStoreForm.name} onChange={(event) => setCreateStoreForm({ ...createStoreForm, name: event.target.value })} /></label>
                    <label>Category name<input required list="create-store-category-choices" maxLength={120} value={createStoreForm.categoryName} onChange={(event) => {
                      const categoryName = event.target.value;
                      const existing = data.categoryChoices.find((choice) => choice.name === categoryName);
                      setCreateStoreForm({ ...createStoreForm, categoryName, ...(existing ? { category: existing.business_category } : {}) });
                    }} placeholder="Choose or type a category" /></label>
                    <datalist id="create-store-category-choices">{data.categoryChoices.map((choice, i) => <option key={`${choice.name}-${i}`} value={choice.name} />)}</datalist>
                    <label>Inventory category<select value={createStoreForm.category} onChange={(event) => setCreateStoreForm({ ...createStoreForm, category: event.target.value })}>{categories.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
                    <label>Store currency<select required value={createStoreForm.currency} onChange={(event) => setCreateStoreForm({ ...createStoreForm, currency: event.target.value })}>
                      {!saasCurrencies.some(([code]) => code === createStoreForm.currency) && <option value={createStoreForm.currency}>{createStoreForm.currency}</option>}
                      {saasCurrencies.map(([code, currencyName]) => <option key={code} value={code}>{code} · {currencyName}</option>)}
                    </select></label>
                    <label>First location<input required value={firstLocation.name} onChange={(event) => setFirstLocation({ ...firstLocation, name: event.target.value })} /></label>
                    <label>Country code<input required maxLength={2} value={firstLocation.countryCode} onChange={(event) => setFirstLocation({ ...firstLocation, countryCode: event.target.value.toUpperCase() })} /></label>
                    <label>City<input value={firstLocation.city} onChange={(event) => setFirstLocation({ ...firstLocation, city: event.target.value })} /></label>
                    <button className="button primary" disabled={busy || storeLimitReached || locationLimitReached}>{busy ? "Creating…" : "Create store"}</button>
                  </form>
                </section>
              )}
            </div>
          )}

          {mode === "team" && (
            <div className="saas-management-stack">
              {canManageTeam ? (
                <>
                  <section className="saas-card">
                    <div className="saas-section-heading"><div><span className="muted">TEAM MEMBERS</span><h2>{memberCountLabel} members, including invitations</h2></div></div>
                    <div className="saas-table-wrap"><table className="saas-table">
                      <thead><tr><th>Member</th><th>Status</th><th>Store access and role</th><th>Action</th></tr></thead>
                      <tbody>{data.members.map((member) => (
                        <tr key={member.id}>
                          <td>{member.name}<small>{member.email}</small></td>
                          <td><span className={`saas-team-status ${member.status}`}>{member.status}</span></td>
                          <td><div className="saas-member-stores">
                            {member.stores.map((entry) => (
                              <div className="saas-member-store-row" key={entry.storeId}>
                                <label>{entry.storeName}
                                  <select
                                    value={entry.roleId ?? ""}
                                    disabled={busy || !["active", "invited", "suspended"].includes(member.status) || String(member.id) === String(data.ownerUserId)}
                                    onChange={(event) => {
                                      if (!event.target.value) return;
                                      setBusy(true);
                                      void fetch("/api/saas/manage", {
                                        method: "POST", headers: { "content-type": "application/json" },
                                        body: JSON.stringify({ action: "team.set-role", userId: member.id, storeId: entry.storeId, roleId: event.target.value }),
                                      }).then(async (response) => {
                                        const result = await response.json();
                                        if (!response.ok) throw new Error(result.error || "Could not assign role.");
                                        setNotice(result.message);
                                        await loadData();
                                      }).catch((requestError: unknown) => setError(requestError instanceof Error ? requestError.message : "Could not assign role."))
                                        .finally(() => setBusy(false));
                                    }}
                                  >
                                    <option value="">No role</option>
                                    {roleOptionsForStores([Number(entry.storeId)]).map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
                                  </select>
                                </label>
                                {["active", "invited", "suspended"].includes(member.status) &&
                                  String(member.id) !== String(data.ownerUserId) &&
                                  String(member.id) !== String(user.id) && (
                                  <button
                                    type="button"
                                    className="text-button danger-text"
                                    disabled={busy}
                                    title={`Remove ${entry.storeName} access`}
                                    onClick={() => {
                                      if (!window.confirm(`Remove ${member.name}'s access to ${entry.storeName}?`)) return;
                                      setBusy(true);
                                      void fetch("/api/saas/manage", {
                                        method: "POST",
                                        headers: { "content-type": "application/json" },
                                        body: JSON.stringify({ action: "team.remove-store", userId: member.id, storeId: entry.storeId }),
                                      }).then(async (response) => {
                                        const result = await response.json();
                                        if (!response.ok) throw new Error(result.error || "Could not remove store access.");
                                        setNotice(result.message);
                                        await loadData();
                                      }).catch((requestError: unknown) => setError(requestError instanceof Error ? requestError.message : "Could not remove store access."))
                                        .finally(() => setBusy(false));
                                    }}
                                  >
                                    Remove
                                  </button>
                                )}
                              </div>
                            ))}
                            {["active", "invited", "suspended"].includes(member.status) &&
                              String(member.id) !== String(data.ownerUserId) && (() => {
                                const unassignedStores = data.stores.filter((store) =>
                                  store.status === "active" &&
                                  !member.stores.some((assigned) => String(assigned.storeId) === String(store.id))
                                );
                                if (!unassignedStores.length) return null;
                                const selection = memberAssignmentSelections[String(member.id)] ?? {
                                  storeId: "",
                                  roleId: String(assignableRoles.find((role) => role.name.toLowerCase() === "viewer")?.id ?? assignableRoles[0]?.id ?? ""),
                                };
                                const selectionRoles = selection.storeId
                                  ? roleOptionsForStores([Number(selection.storeId)])
                                  : assignableRoles;
                                return (
                                  <form className="saas-member-assign-form" onSubmit={(event) => void assignStoreToMember(event, member)}>
                                    <select
                                      aria-label={`Store to assign to ${member.name}`}
                                      value={selection.storeId}
                                      disabled={busy}
                                      onChange={(event) => setMemberAssignmentSelections((current) => ({
                                        ...current,
                                        [String(member.id)]: {
                                          storeId: event.target.value,
                                          roleId: String(roleOptionsForStores(event.target.value ? [Number(event.target.value)] : []).find((role) => role.name.toLowerCase() === "viewer")?.id ??
                                            roleOptionsForStores(event.target.value ? [Number(event.target.value)] : [])[0]?.id ?? ""),
                                        },
                                      }))}
                                    >
                                      <option value="">Assign another store</option>
                                      {unassignedStores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
                                    </select>
                                    <select
                                      aria-label={`Role for ${member.name} in selected store`}
                                      value={selection.roleId}
                                      disabled={busy}
                                      onChange={(event) => setMemberAssignmentSelections((current) => ({
                                        ...current,
                                        [String(member.id)]: { ...selection, roleId: event.target.value },
                                      }))}
                                    >
                                      {selectionRoles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
                                    </select>
                                    {!selectionRoles.length && <small>Choose a store where you have a role you can grant, or create a permitted role.</small>}
                                    <button className="button secondary" type="submit" disabled={busy || !selection.storeId || !selectionRoles.length}>Assign</button>
                                  </form>
                                );
                              })()}
                          </div></td>
                          <td>
                            {String(member.id) === String(data.ownerUserId) ? "Owner" : String(member.id) === String(user.id) ? "You" : (
                              <div className="saas-team-row-actions">
                                {member.status === "active" && (
                                  <>
                                    <button type="button" className="text-button" disabled={busy} onClick={() => void runTeamAction("team.password-reset", member)}>Reset password</button>
                                    <button type="button" className="text-button danger-text" disabled={busy} onClick={() => void runTeamAction("team.suspend", member)}>Suspend</button>
                                  </>
                                )}
                                {member.status === "suspended" && (
                                  <>
                                    <button type="button" className="text-button" disabled={busy} onClick={() => void runTeamAction("team.reactivate", member)}>Reactivate</button>
                                    <button type="button" className="text-button danger-text" disabled={busy} onClick={() => void runTeamAction("team.delete", member)}>Delete</button>
                                  </>
                                )}
                                {member.status === "invited" && (
                                  <button type="button" className="text-button danger-text" disabled={busy} onClick={() => void runTeamAction("team.suspend", member)}>Cancel invite</button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}</tbody>
                    </table></div>
                  </section>
                  <div className="saas-management-split">
                    <section className="saas-card">
                      <h2>Invite or add a member</h2>
                      <p>Verified accounts are added immediately. New accounts receive an email invitation to set a password. In development, new accounts are created locally without sending email.</p>
                      <form className="saas-admin-form" onSubmit={(event) => void submitAction(event, {
                        action: "team.add", ...memberForm,
                      })}>
                        <label>Account email<input required type="email" maxLength={254} value={memberForm.email} onChange={(event) => setMemberForm({ ...memberForm, email: event.target.value })} /></label>
                        <fieldset className="saas-store-assignment">
                          <legend>Assigned stores</legend>
                          <small>Leave all unchecked to use the default/current store.</small>
                          {data.stores.filter((store) => store.status === "active").map((store) => {
                            const checked = memberForm.storeIds.includes(String(store.id));
                            return (
                              <label className="saas-store-assignment-row" key={store.id}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(event) => setMemberForm((current) => ({
                                    ...current,
                                    storeIds: event.target.checked
                                      ? [...current.storeIds, String(store.id)]
                                      : current.storeIds.filter((storeId) => storeId !== String(store.id)),
                                  }))}
                                />
                                <span>{store.name}</span>
                              </label>
                            );
                          })}
                        </fieldset>
                        <label>Role<select required value={memberForm.roleId} onChange={(event) => setMemberForm({ ...memberForm, roleId: event.target.value })}>
                          {memberAssignableRoles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
                        </select></label>
                        {memberLimitReached && <p className="saas-plan-limit-note">Your current plan has reached its team member limit.</p>}
                        {!memberAssignableRoles.length && <p className="saas-plan-limit-note">Create a role with permissions you can grant on every selected store before adding team members.</p>}
                        <button className="button primary" disabled={busy || !memberAssignableRoles.length || memberLimitReached}>{busy ? "Saving…" : "Invite / add member"}</button>
                      </form>
                    </section>
                    <section className="saas-card">
                      <h2>{editingRoleId ? "Edit role permissions" : "Create role"}</h2>
                      <form className="saas-admin-form" onSubmit={(event) => void submitAction(event, {
                        action: editingRoleId ? "role.update-permissions" : "role.create",
                        ...(editingRoleId ? { roleId: editingRoleId } : {}),
                        name: roleForm.name,
                        description: roleForm.description,
                        permissions: roleForm.permissions,
                      })}>
                        {editingRoleId && <label>Role<select value={editingRoleId} onChange={(event) => {
                          const role = data.roles.find((candidate) => String(candidate.id) === event.target.value);
                          setEditingRoleId(event.target.value);
                          if (role) setRoleForm({ name: role.name, description: role.description ?? "", permissions: role.permissions });
                        }}>{data.roles.filter((role) => role.name.toLowerCase() !== "owner").map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label>}
                        <label>Role name<input required maxLength={80} value={roleForm.name} onChange={(event) => setRoleForm({ ...roleForm, name: event.target.value })} /></label>
                        <label>Description<input value={roleForm.description} onChange={(event) => setRoleForm({ ...roleForm, description: event.target.value })} /></label>
                        <fieldset className="saas-permission-options">
                          <legend>Permissions you can grant</legend>
                          {data.permissions.filter((permission) => user.organizationPermissions.includes(permission.key)).map((permission) => (
                            <label key={permission.key}>
                              <input type="checkbox" checked={roleForm.permissions.includes(permission.key)} onChange={(event) => setRoleForm((current) => ({
                                ...current,
                                permissions: event.target.checked
                                  ? [...current.permissions, permission.key]
                                  : current.permissions.filter((key) => key !== permission.key),
                              }))} />
                              <span><strong>{permission.key}</strong><small>{permission.description}</small></span>
                            </label>
                          ))}
                        </fieldset>
                        <button className="button primary" disabled={busy}>{editingRoleId ? "Save permissions" : "Create role"}</button>
                        {!editingRoleId && <button type="button" className="button" onClick={() => {
                          const role = data.roles.find((candidate) => candidate.name.toLowerCase() !== "owner");
                          if (!role) return setError("Create a custom role before editing role permissions.");
                          setEditingRoleId(String(role.id));
                          setRoleForm({ name: role.name, description: role.description ?? "", permissions: role.permissions });
                        }}>Edit existing role</button>}
                        {editingRoleId && <button type="button" className="button" onClick={() => {
                          setEditingRoleId("");
                          setRoleForm({ name: "", description: "", permissions: [] });
                        }}>Create a new role instead</button>}
                      </form>
                    </section>
                  </div>
                </>
              ) : <section className="saas-card"><p>You need organization-wide team management access to change member roles and permissions.</p></section>}
            </div>
          )}

          {mode === "settings" && (
            <section className="saas-card saas-settings-card">
              {canManageOrganization ? (
                <>
                  <div className="saas-section-heading"><div><span className="muted">ORGANIZATION</span><h2>Business profile</h2></div></div>
                  <p className="saas-settings-note">Set business identity here. Manage store currency in Store details and each time zone under that store’s Locations.</p>
                  <form className="saas-admin-form saas-settings-form" onSubmit={(event) => void submitAction(event, {
                    action: "settings.update", ...organizationForm,
                  })}>
                    <label>Business name<input required maxLength={120} value={organizationForm.name} onChange={(event) => setOrganizationForm({ ...organizationForm, name: event.target.value })} /></label>
                    <label>Brand logo URL<input type="url" maxLength={1000} value={organizationForm.brandLogoUrl} onChange={(event) => setOrganizationForm({ ...organizationForm, brandLogoUrl: event.target.value })} placeholder="https://example.com/logo.png" /><small className="muted">Shown in your workspace sidebar. Leave blank to use your business initial.</small></label>
                    <label>Default category for new stores<select value={organizationForm.category} onChange={(event) => setOrganizationForm({ ...organizationForm, category: event.target.value })}>
                      {categories.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                    </select><small className="muted">Each store’s category and currency are managed under Store details.</small></label>
                    <button className="button primary" disabled={busy}>Save business settings</button>
                  </form>
                  <section className="saas-owner-email-section">
                    <div className="saas-section-heading">
                      <div><span className="muted">OWNER ACCOUNT</span><h2>Sign-in email</h2></div>
                    </div>
                    <p className="saas-owner-email-help">This email is used to sign in and recover the owner account. A change only takes effect after the new address is verified.</p>
                    <div className="saas-owner-email-current">
                      <div><small>Current owner email</small><strong>{data.organization.owner_email ?? "Visible to the owner and team administrators only"}</strong></div>
                      <span className={`saas-owner-email-status${data.organization.owner_email && data.organization.owner_email_verified ? " verified" : ""}`}>
                        {!data.organization.owner_email
                          ? "Private"
                          : data.organization.owner_email_verified ? "Verified" : "Not verified"}
                      </span>
                    </div>
                    {String(user.id) === String(data.ownerUserId) ? (
                      <form className="saas-owner-email-form" onSubmit={(event) => void requestOwnerEmailChange(event)}>
                        <label>New email address<input required type="email" maxLength={254} autoComplete="email" value={ownerEmailDraft} onChange={(event) => setOwnerEmailDraft(event.target.value)} /></label>
                        <label>Current password<input required type="password" maxLength={128} autoComplete="current-password" value={ownerPassword} onChange={(event) => setOwnerPassword(event.target.value)} /></label>
                        <button className="button" disabled={busy || !ownerEmailDraft || !ownerPassword}>{busy ? "Sending…" : "Send verification link"}</button>
                      </form>
                    ) : (
                      <p className="saas-owner-email-help">Only the organization owner can request a sign-in email change.</p>
                    )}
                  </section>
                </>
              ) : <p>You need organization-wide store management access to change business settings.</p>}
            </section>
          )}
        </>
      )}
    </div>
  );
}

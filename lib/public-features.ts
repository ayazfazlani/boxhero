export type PublicFeatureSection = {
  title: string;
  description: string;
  bullets: string[];
};

export type PublicFeatureGuideSection = {
  title: string;
  paragraphs: string[];
};

export type PublicFeatureFaq = {
  question: string;
  answer: string;
};

export type PublicFeature = {
  slug: string;
  title: string;
  eyebrow: string;
  description: string;
  intro: string;
  sections: PublicFeatureSection[];
  guideSections: PublicFeatureGuideSection[];
  faqs: PublicFeatureFaq[];
};

export const publicFeatures: PublicFeature[] = [
  {
    slug: "retail-pos",
    title: "Retail POS and checkout",
    eyebrow: "Fast point of sale",
    description: "A retail POS system for quick checkout, flexible payments, and clear receipts across your shop.",
    intro: "Keep checkout simple for staff and customers. Find products quickly, complete sales, and keep every transaction connected to inventory.",
    sections: [
      {
        title: "Checkout built for busy counters",
        description: "Search the catalog or scan a barcode to add products and variants to a sale without slowing down the queue.",
        bullets: ["Product and variant lookup", "Barcode scanner support", "Clear sale totals and receipts"],
      },
      {
        title: "Sales and stock stay connected",
        description: "Completed sales are recorded against your inventory so your team can see what sold and what remains.",
        bullets: ["Consistent sales records", "Inventory updates after checkout", "Sales reporting by date and location"],
      },
    ],
    guideSections: [
      {
        title: "A practical point-of-sale workflow",
        paragraphs: [
          "A retail point-of-sale system should help a cashier move from product lookup to a completed sale without losing track of what was sold. In POS for Shops, staff can search the catalog or use a compatible barcode scanner to find an item, choose the relevant variant, review the sale, and record the transaction. This gives a small shop a repeatable checkout process instead of relying on handwritten totals or separate records.",
          "Product variants matter at the register: a clothing shop may sell several sizes of one design, while an electronics retailer may distinguish models or colors. Keeping those items organized in the catalog helps staff select the right product and gives managers clearer sales and stock records. Set up product names, prices, and variant information before inviting the team to use the register.",
        ],
      },
      {
        title: "Use checkout data to support store operations",
        paragraphs: [
          "When sales and inventory are managed in the same workspace, the team can use recorded transactions to understand which products are moving and where stock needs attention. Owners can review sales activity and inventory reports to inform purchasing and replenishment decisions. The software supports operational visibility; it does not replace accounting advice or guarantee a particular sales result.",
          "For a new counter, start with the products and variants you sell most often, confirm your payment and receipt workflow, and test a few sample transactions with staff. If you use a scanner or receipt printer, verify that hardware with your own device before opening. The related pages below explain inventory management, barcode scanning, and sales reports in more detail.",
        ],
      },
    ],
    faqs: [
      {
        question: "Can a retail POS system work with a barcode scanner?",
        answer: "POS for Shops supports standard USB and Bluetooth scanners that enter barcode values like keyboard input. Assign barcodes to the right product variants and test your scanner and browser setup before using it for live checkout.",
      },
      {
        question: "Does the POS automatically track the items sold?",
        answer: "Sales are connected to inventory workflows so teams can review what was sold and their current stock. Accurate results depend on a correctly maintained catalog and recorded transactions.",
      },
      {
        question: "Is POS for Shops a replacement for accounting software?",
        answer: "It provides sales and operational reports for retailers, but the figures should not be treated as audited accounts or tax advice. Confirm financial reporting requirements with your accountant.",
      },
    ],
  },
  {
    slug: "inventory-management",
    title: "Retail inventory management",
    eyebrow: "Know what is in stock",
    description: "Manage products, variants, stock levels, and inventory locations from one retail inventory system.",
    intro: "Replace disconnected spreadsheets with a shared view of your product catalog and current stock across stores and warehouses.",
    sections: [
      {
        title: "A catalog your team can maintain",
        description: "Organize products with categories, variants, SKUs, barcodes, and product details suited to your business.",
        bullets: ["Products and product variants", "Category-based organization", "Bulk spreadsheet import and export"],
      },
      {
        title: "Track stock by location",
        description: "Review available quantities by store or warehouse and keep movement records for operational visibility.",
        bullets: ["Inventory balances by location", "Stock adjustments and movement history", "Reorder-level tracking"],
      },
    ],
    guideSections: [
      {
        title: "Build a product catalog staff can trust",
        paragraphs: [
          "Retail inventory control starts with a useful catalog. Record product names and categories consistently, then add variants when an item comes in different sizes, colors, models, or other options. SKUs and barcodes can help staff identify stock during receiving and checkout. A clean catalog makes searches more reliable and reduces the chance of treating two different items as one.",
          "If you are moving from spreadsheets, review the existing list before importing it: remove duplicates, standardize category labels, and make sure each variant has the right identifiers. Assign a team member to maintain product changes so that new items and discontinued lines do not leave the catalog out of date. The system supports bulk spreadsheet import and export for catalog administration.",
        ],
      },
      {
        title: "Understand quantities and stock movements",
        paragraphs: [
          "A single total can hide an important detail: stock may be in a back room, a warehouse, or another branch. POS for Shops records inventory by location and keeps movement history for operational review. Managers can compare what is available at different locations, investigate adjustments, and use reorder levels where configured to help plan replenishment.",
          "Inventory software is only as dependable as the activity entered into it. Record receipts and adjustments promptly, use transfers when stock changes locations, and investigate differences during a regular count. These habits help a small retailer progress from periodic spreadsheet updates to a more consistent view of stock. See the related multi-store inventory page for branch-specific workflows.",
        ],
      },
    ],
    faqs: [
      {
        question: "Can I track inventory in more than one store or warehouse?",
        answer: "Yes. Stock can be organized by store and inventory location, so teams can review quantities in the context of where items are held rather than relying only on one combined total.",
      },
      {
        question: "What should I prepare before moving inventory from a spreadsheet?",
        answer: "Standardize product names and categories, remove duplicate rows, distinguish variants, and check SKUs, barcodes, and opening quantities. Review a small sample after import before relying on the catalog.",
      },
      {
        question: "Does the system guarantee that my stock counts will always be accurate?",
        answer: "No software can guarantee physical accuracy without consistent receiving, sales, transfers, adjustments, and stock counts. POS for Shops provides records and location views to help teams manage those processes.",
      },
    ],
  },
  {
    slug: "barcode-scanning",
    title: "Barcode scanning and label printing",
    eyebrow: "Scan and identify products",
    description: "Use barcode scanners to find products at checkout and print product labels for your retail inventory.",
    intro: "Speed up product lookup at the counter and make items easier to identify on shelves with barcode-based workflows.",
    sections: [
      {
        title: "Scan products at checkout",
        description: "Use compatible USB or Bluetooth scanners that enter barcode values like a keyboard to find matching products.",
        bullets: ["Quick barcode product lookup", "Barcode assignment to variants", "A smoother checkout workflow"],
      },
      {
        title: "Prepare product labels",
        description: "Generate printable labels for products and variants to help staff identify stock and pricing.",
        bullets: ["Barcode label printing", "Product and variant identification", "Works alongside inventory management"],
      },
    ],
    guideSections: [
      {
        title: "Make scanning useful at the counter",
        paragraphs: [
          "A barcode is a quick way to identify a specific item, but the scan only helps when it matches the right product or variant in your catalog. Add the barcode to the appropriate variant, then scan it in the register to confirm that the expected item appears. This is especially useful for products with similar names, packaged goods, and retail assortments where staff need a fast, consistent lookup method.",
          "Most USB and Bluetooth scanners work by typing the scanned value into the focused field, much like a keyboard. That makes compatibility straightforward, but the browser, scanner mode, and register input still need to be tested together. Check that the cursor is in the correct field, scan several examples, and include products with variants in your test before relying on scanning during busy periods.",
        ],
      },
      {
        title: "Create labels that are easy to use",
        paragraphs: [
          "Product labels help staff identify items on shelves, during receiving, and while counting stock. A clear label should make the printed barcode easy for your scanner to read and the item easy for a person to recognize. Use the label tools to prepare barcodes for catalog items and variants, then print a test sheet with your chosen printer and paper size before producing a full batch.",
          "Barcode printing and barcode scanning are related but separate steps: creating a label does not automatically verify that the code was assigned to the correct variant. Scan a sample from the printed label and compare the result with your catalog. The related retail POS and inventory pages explain how these tools fit into checkout and catalog workflows.",
        ],
      },
    ],
    faqs: [
      {
        question: "Do I need a special barcode scanner?",
        answer: "A standard USB or Bluetooth scanner that sends barcode values as keyboard input is supported in the usual workflow. Check the scanner documentation and test it with your device and browser before purchase or rollout.",
      },
      {
        question: "Should each product variant have its own barcode?",
        answer: "When variants represent different sellable items, assigning the matching barcode to each variant helps the register select the correct size, color, or model. Review the catalog mapping before printing labels.",
      },
      {
        question: "Can I print labels directly from the system?",
        answer: "The workspace includes barcode label printing. Actual layout and print results depend on your printer, browser print settings, label stock, and the product data you configure, so print and scan a test first.",
      },
    ],
  },
  {
    slug: "online-store",
    title: "Online store for local retailers",
    eyebrow: "Your products online",
    description: "Publish selected products in a public online storefront and let customers enquire or order through WhatsApp.",
    intro: "Give customers a convenient way to browse what your shop offers while your team continues managing products and stock in one place.",
    sections: [
      {
        title: "A shareable shop page",
        description: "Create a public storefront for your business and choose the products and locations customers can browse.",
        bullets: ["Public store URL", "Product descriptions and images", "Store contact and location information"],
      },
      {
        title: "Customer enquiries through WhatsApp",
        description: "Let shoppers send product enquiries through WhatsApp with item details ready to review with your team.",
        bullets: ["WhatsApp enquiry links", "Public product pages", "Inventory-aware product listings"],
      },
    ],
    guideSections: [
      {
        title: "Give customers a place to browse your products",
        paragraphs: [
          "A public storefront gives a local retailer a shareable web address where customers can view selected products and learn about the shop. Choose which active products to publish, provide clear descriptions and useful images, and keep store contact details current. A focused catalog is easier for shoppers to browse than an unfiltered export of every item in the back office.",
          "Store teams can manage the product catalog in the same platform they use for inventory operations. Before sharing the storefront, review product names, prices, descriptions, publication settings, and the locations whose stock should be visible. Check the public pages on a phone as well as a desktop so customers can read details and reach your business comfortably.",
        ],
      },
      {
        title: "Use WhatsApp for product enquiries",
        paragraphs: [
          "For retailers who already speak with customers through WhatsApp, product enquiry links can make the first message more specific. A shopper can start a conversation about an item, and staff can confirm availability, answer questions, and arrange the next step directly with the customer. This can complement an in-person shop without requiring the retailer to operate a separate ecommerce catalog.",
          "Set expectations clearly: the storefront supports browsing and WhatsApp enquiries, but it is not an online payment gateway or an automated order-fulfillment service. Staff should confirm the final price, availability, delivery or pickup arrangements, and payment method directly. The related inventory and multi-store pages cover catalog upkeep and location operations.",
        ],
      },
    ],
    faqs: [
      {
        question: "Can I publish only selected products?",
        answer: "Yes. Product publication is controlled in the catalog, allowing the shop to choose which active products appear on its public storefront.",
      },
      {
        question: "Can customers pay online through the storefront?",
        answer: "The current storefront supports product browsing and WhatsApp enquiries. It does not provide online payment processing or automated order fulfillment.",
      },
      {
        question: "What should I check before sharing my store link?",
        answer: "Review product visibility, descriptions, images, prices, contact details, and the locations configured for the storefront. Test the link on mobile and desktop and confirm enquiry links open the right business contact.",
      },
    ],
  },
  {
    slug: "sales-analytics",
    title: "Retail sales reports and analytics",
    eyebrow: "Understand your sales",
    description: "Review retail sales activity, revenue, product performance, and margins with reports for your business.",
    intro: "Turn day-to-day sales activity into useful information for inventory decisions and store operations.",
    sections: [
      {
        title: "See what is selling",
        description: "Use sales and product reports to understand business activity across the periods and locations you manage.",
        bullets: ["Sales summaries", "Product and category performance", "Date-based reporting"],
      },
      {
        title: "Monitor operational activity",
        description: "Keep useful records of inventory movements and team activity alongside your sales data.",
        bullets: ["Inventory movement history", "Gross margin reporting where available", "Reports for store operations"],
      },
    ],
    guideSections: [
      {
        title: "Use sales reports to ask better retail questions",
        paragraphs: [
          "Retail reports are most useful when they answer a concrete question. Which products moved during a chosen period? Did one store record more activity than another? Are certain categories appearing regularly in sales? POS for Shops brings sales and product information into reports that help owners review operating activity without manually assembling separate register notes.",
          "Start by choosing a consistent date range and reviewing the underlying transactions when a number looks unexpected. Check that sales have been recorded against the correct products and locations, and use product categories consistently. A report can surface patterns worth investigating, but it cannot explain the cause by itself; compare the result with promotions, stock availability, seasonal changes, and what staff observe in the shop.",
        ],
      },
      {
        title: "Treat margins as an operational estimate",
        paragraphs: [
          "Where the workspace reports gross margin, the result depends on the selling price and cost information maintained for products. Missing or outdated costs can make a margin figure misleading. Keep product costs current and treat the report as an operational estimate for comparison and follow-up, not as audited accounting, tax reporting, or a substitute for a finance system.",
          "A practical review routine is to look at sales activity, check fast-moving items against available stock, and follow up on products whose margins or quantities appear unusual. If your team needs to investigate a change, inventory movement history can provide additional context. The related POS and stock-control pages cover these connected workflows.",
        ],
      },
    ],
    faqs: [
      {
        question: "What can a small retailer learn from POS reports?",
        answer: "Sales summaries and product reporting can help retailers review activity by period and product, spot items worth investigating, and connect sales review to replenishment decisions.",
      },
      {
        question: "Are gross margin reports audited financial statements?",
        answer: "No. Margin figures depend on the costs and transactions entered into the system and are intended as operational estimates. They are not audited accounts, tax advice, or a replacement for accounting software.",
      },
      {
        question: "Why might a report not match my expectations?",
        answer: "Check the selected date range, recorded transactions, product assignments, locations, and current product costs. Reports reflect entered data, so investigate source records before making a decision.",
      },
    ],
  },
  {
    slug: "team-management",
    title: "Retail team and staff permissions",
    eyebrow: "Set up roles for your team",
    description: "Manage staff access with role-based permissions for retail stores, registers, and inventory workflows.",
    intro: "Give each team member access that matches their responsibilities, while owners and managers retain oversight of store operations.",
    sections: [
      {
        title: "Organize access by role",
        description: "Assign roles and permissions so staff can use the tools needed for their work without sharing owner access.",
        bullets: ["Team member accounts", "Role-based permissions", "Access scoped to stores"],
      },
      {
        title: "Keep a record of changes",
        description: "Review important account and operational activity to support clearer responsibility across your team.",
        bullets: ["Membership management", "Role and permission controls", "Administrative audit history"],
      },
    ],
    guideSections: [
      {
        title: "Give each staff member appropriate access",
        paragraphs: [
          "Sharing one owner login across a shop makes it difficult to control access or understand who performed a task. With team accounts and role-based permissions, an owner can invite staff and grant the access needed for their responsibilities. A cashier may need checkout access, while a manager may also need to review inventory or reports. Set roles deliberately rather than giving every account the same broad permissions.",
          "Before inviting a team, write down the tasks each position performs and map those tasks to the available permissions. Start with the least access needed to do the job, then adjust when a genuine business need appears. Review memberships when responsibilities change or a staff member leaves. These steps support clearer account management, though organizations remain responsible for their own employment and access policies.",
        ],
      },
      {
        title: "Keep permissions aligned with store responsibilities",
        paragraphs: [
          "Retail teams often work at different branches or in different roles. Store assignments and organization-level permissions help owners distinguish work that applies across the business from duties limited to a location. Check which stores a member can access and test the role using an appropriate account before relying on it in day-to-day operations.",
          "Audit and activity records can help administrators review changes and investigate questions about account access. They are most valuable when accounts are individual, roles are named clearly, and membership updates happen promptly. The related checkout and multi-store pages explain the workflows your team may need access to.",
        ],
      },
    ],
    faqs: [
      {
        question: "Can staff use separate accounts instead of sharing a login?",
        answer: "Yes. Team members can have their own accounts and assigned roles, which helps keep access tied to an individual rather than a shared owner credential.",
      },
      {
        question: "Can permissions differ between store locations?",
        answer: "Access can be assigned in relation to stores and organization responsibilities. Review each member’s assignments and permissions to confirm they match the tasks they should perform.",
      },
      {
        question: "What is a good first step when setting up staff permissions?",
        answer: "List each role’s actual tasks, give the role only the access needed for those tasks, and test the experience with a suitable account before the team depends on it.",
      },
    ],
  },
  {
    slug: "mobile-pos",
    title: "Mobile POS for phones and tablets",
    eyebrow: "Run your shop on the go",
    description: "Use the web-based POS and inventory system on compatible phones, tablets, laptops, and desktop devices.",
    intro: "Access your workspace from the devices your team already uses, whether they are at the register, on the shop floor, or managing stock.",
    sections: [
      {
        title: "A flexible retail workspace",
        description: "Use responsive web pages for day-to-day sales and inventory tasks on a range of screen sizes.",
        bullets: ["Phone and tablet-friendly workspace", "Compatible desktop web access", "Installable progressive web app"],
      },
      {
        title: "Keep essential workflows close",
        description: "Look up products, review stock, and support checkout from a device that fits your store setup.",
        bullets: ["Product lookup", "Stock visibility", "Checkout and store operations"],
      },
    ],
    guideSections: [
      {
        title: "Choose devices that fit the way your shop works",
        paragraphs: [
          "A mobile POS can be useful when the checkout counter is not the only place staff need product information. A phone or tablet can help a team member look up an item on the shop floor, check catalog details, or access the workspace in a compact store. At a fixed register, a larger tablet, laptop, or desktop can provide more room for product lists and checkout controls.",
          "POS for Shops is a web-based workspace designed to work across phones, tablets, laptops, and desktop browsers. The exact experience depends on screen size, browser, network, and any connected hardware. Before choosing a device for a permanent register, test the full process your team uses: product search, variant selection, sale review, payment recording, and receipt printing if required.",
        ],
      },
      {
        title: "Set up a reliable mobile checkout station",
        paragraphs: [
          "A dependable mobile register needs more than a touchscreen. Consider a stable stand, charging access, a secure network, and a way to connect any scanner or printer your workflow requires. Train staff on where to find products and how to review a sale before completing it. A short test with real catalog examples can uncover small-screen usability issues before they affect customers.",
          "The application can be installed as a progressive web app on compatible devices, making it easier to open from the home screen. Installation does not remove the need for a suitable internet connection or guarantee every browser feature works identically on every device. The related POS and inventory pages explain checkout and stock lookup in more detail.",
        ],
      },
    ],
    faqs: [
      {
        question: "Can I use a phone or tablet as a retail POS?",
        answer: "The web-based workspace supports compatible phones, tablets, laptops, and desktops. Test the device, browser, network, and any peripherals with your actual checkout workflow before adopting it as a register.",
      },
      {
        question: "Is POS for Shops an installable mobile app?",
        answer: "It is a web application that can be installed as a progressive web app on compatible devices. Availability and installation steps depend on the device and browser.",
      },
      {
        question: "Will mobile checkout work without internet?",
        answer: "Do not assume every checkout or inventory action works offline. Confirm connectivity requirements for your workflow and test network interruptions before relying on a mobile device in production.",
      },
    ],
  },
  {
    slug: "multi-store-management",
    title: "Multi-store inventory and stock transfers",
    eyebrow: "Coordinate multiple locations",
    description: "Manage retail branches and warehouses with location-based inventory and inter-store stock movement records.",
    intro: "Keep a clearer picture of stock across your business as it moves between shops, storage locations, and teams.",
    sections: [
      {
        title: "Separate stock by location",
        description: "Track inventory at each store or warehouse instead of relying on one combined stock total.",
        bullets: ["Multiple stores and branches", "Store and warehouse locations", "Location-specific inventory balances"],
      },
      {
        title: "Record stock movement",
        description: "Document transfers and adjustments so teams can understand where inventory changed and why.",
        bullets: ["Inter-location stock transfers", "Movement history", "Inventory reconciliation support"],
      },
    ],
    guideSections: [
      {
        title: "Give every branch a useful stock view",
        paragraphs: [
          "When a retailer adds branches or a warehouse, a single business-wide quantity no longer answers the everyday question: where is the item? Location-based inventory helps staff and managers see stock in the context of each store and storage area. This is useful when deciding whether to replenish a branch from a warehouse, check another location for an item, or plan a transfer before placing a new supplier order.",
          "Set up stores and inventory locations with names your team recognizes, then make sure receiving and adjustment workflows use the correct location. For products held at several branches, maintain quantities as work happens instead of waiting for a monthly spreadsheet update. Clear location naming and consistent staff habits make multi-store reports easier to interpret.",
        ],
      },
      {
        title: "Record transfers instead of losing the trail",
        paragraphs: [
          "A transfer changes where stock is held, not just the total owned by the business. Recording movement between locations gives the team a history to consult if expected quantities and physical counts do not match. Agree who can request and confirm transfers, how staff record receiving differences, and when they perform a count at each branch.",
          "A transfer record cannot verify that a box physically arrived or that every item was packed correctly; staff still need a clear handoff process. Use movement history as part of reconciliation and investigate discrepancies with the people who handled the stock. The related inventory and team-permissions pages cover those connected workflows.",
        ],
      },
    ],
    faqs: [
      {
        question: "Can I manage stock across multiple retail branches?",
        answer: "Yes. The platform supports multiple stores and inventory locations, with stock balances and movement records associated with locations.",
      },
      {
        question: "Does a stock transfer confirm that items arrived?",
        answer: "A software record documents the movement entered by your team; it cannot physically verify delivery or item condition. Use an agreed dispatch and receiving process to confirm transfers.",
      },
      {
        question: "How do I reduce mismatches between reported and counted stock?",
        answer: "Record receipts, sales, transfers, and adjustments at the right location as they happen, perform regular counts, and investigate differences against movement history.",
      },
    ],
  },
];

export function getPublicFeature(slug: string): PublicFeature | undefined {
  return publicFeatures.find((feature) => feature.slug === slug);
}

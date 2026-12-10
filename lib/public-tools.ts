export type PublicToolField = {
  key: string;
  label: string;
  placeholder: string;
  type: "text" | "number" | "select";
  options?: Array<{ label: string; value: string }>;
  min?: number;
  step?: number;
};

export type PublicTool = {
  slug: string;
  name: string;
  category: string;
  summary: string;
  metaDescription: string;
  intro: string;
  howTo: string[];
  useCases: string[];
  fields: PublicToolField[];
  resultLabel: string;
  formula?: string;
};

export type PublicToolFaq = {
  question: string;
  answer: string;
};

export const publicTools: PublicTool[] = [
  {
    slug: "barcode-generator",
    name: "Barcode Generator",
    category: "Product identification",
    summary: "Create a printable CODE128 barcode for a product, SKU, or shelf label in your browser.",
    metaDescription: "Generate and download a CODE128 barcode for retail product labels. Runs in your browser; your value is not uploaded.",
    intro: "Create a barcode graphic from a product code or SKU, then download the SVG for a label layout. This tool generates a CODE128 symbol; it does not register a barcode number or check whether a code is licensed for retail use.",
    howTo: [
      "Enter the exact code you want printed, such as a store-assigned SKU.",
      "Check the preview and make sure the bars and human-readable text are clear.",
      "Download the SVG and test-scan a printed sample before labeling stock.",
    ],
    useCases: ["Making internal shelf or bin labels", "Printing a sample label for a new product", "Testing a store-assigned SKU before adding it to a catalog"],
    fields: [{ key: "value", label: "Barcode value", placeholder: "e.g. SHOP-TSHIRT-BLK-M", type: "text" }],
    resultLabel: "Generated barcode",
  },
  {
    slug: "qr-code-generator",
    name: "QR Code Generator",
    category: "Product identification",
    summary: "Turn a product URL, store link, or short instruction into a downloadable QR code.",
    metaDescription: "Create a downloadable QR code for a product page, store link, or shop instruction. QR data stays in your browser.",
    intro: "Make a QR image customers or staff can scan to open a product page, a public shop, or another short piece of text. The code is generated locally in your browser, so the text you enter is not sent to a QR service.",
    howTo: [
      "Paste a complete URL or enter the short text you want encoded.",
      "Scan the preview with a phone to confirm it opens the right destination.",
      "Download the PNG and print a test at the size you plan to use.",
    ],
    useCases: ["Putting a public product or store link on a counter card", "Linking a shelf label to online product details", "Creating a QR for a staff-only inventory instruction"],
    fields: [{ key: "value", label: "Text or URL", placeholder: "https://your-store.example/product", type: "text" }],
    resultLabel: "Generated QR code",
  },
  {
    slug: "barcode-scanner",
    name: "Barcode Scanner",
    category: "Product identification",
    summary: "Read a barcode with a compatible device camera or paste a scanner value to inspect it.",
    metaDescription: "Scan a retail barcode with a supported browser camera or enter its value manually. Camera access stays on your device.",
    intro: "Inspect a product barcode using your device camera where the browser supports Barcode Detection, or enter the value manually. Camera frames are processed in the browser and are not uploaded.",
    howTo: [
      "Choose Start camera and allow camera access when your browser asks.",
      "Hold one barcode steady, centered, and well lit in the camera frame.",
      "If camera scanning is unavailable, scan into or type in the manual field.",
    ],
    useCases: ["Checking a label before putting it on products", "Capturing a code during a stock count", "Verifying the value a handheld scanner sends"],
    fields: [{ key: "manual", label: "Manual barcode input", placeholder: "Scan here or type a code", type: "text" }],
    resultLabel: "Scanned value",
  },
  {
    slug: "sku-generator",
    name: "SKU Generator",
    category: "Product identification",
    summary: "Build a readable store SKU from a prefix, product name, variant, and sequence number.",
    metaDescription: "Generate a consistent internal SKU from a product name, variant, prefix, and optional sequence number.",
    intro: "Create a short, readable internal stock-keeping unit for products and variants. A generated SKU is an identifier for your own catalog, not a UPC or EAN number and not proof of a globally unique barcode.",
    howTo: [
      "Choose a short prefix that identifies your shop or product family.",
      "Enter the product and variant attributes that distinguish this item.",
      "Review the resulting code against your existing catalog before saving it.",
    ],
    useCases: ["Naming product variants consistently", "Preparing a new catalog for import", "Separating colors, sizes, or model numbers"],
    fields: [
      { key: "prefix", label: "Shop or category prefix", placeholder: "SHOP", type: "text" },
      { key: "product", label: "Product name", placeholder: "Classic Tee", type: "text" },
      { key: "variant", label: "Variant (optional)", placeholder: "Black M", type: "text" },
      { key: "sequence", label: "Sequence number (optional)", placeholder: "001", type: "text" },
    ],
    resultLabel: "Suggested SKU",
  },
  {
    slug: "profit-margin-calculator",
    name: "Profit Margin Calculator",
    category: "Pricing and profit",
    summary: "Calculate gross profit and gross margin from a selling price and unit cost.",
    metaDescription: "Calculate per-item gross profit and gross margin from retail selling price and product cost.",
    intro: "Compare a product's selling price with its direct unit cost to estimate gross profit and gross margin per item. This simple calculation does not include rent, wages, payment fees, tax, shipping, or other operating expenses.",
    howTo: ["Enter the selling price per unit.", "Enter the cost you paid per unit.", "Use the margin percentage to compare products on a consistent basis."],
    useCases: ["Reviewing a proposed shelf price", "Comparing margins between product lines", "Checking the effect of a supplier cost change"],
    fields: [
      { key: "price", label: "Selling price per unit", placeholder: "0.00", type: "number", min: 0, step: 0.01 },
      { key: "cost", label: "Unit cost", placeholder: "0.00", type: "number", min: 0, step: 0.01 },
    ],
    resultLabel: "Gross profit and margin",
    formula: "Gross profit = selling price - unit cost. Gross margin = gross profit ÷ selling price × 100.",
  },
  {
    slug: "markup-price-calculator",
    name: "Markup Price Calculator",
    category: "Pricing and profit",
    summary: "Set a target markup on unit cost and calculate a suggested selling price.",
    metaDescription: "Calculate a retail selling price from unit cost and a chosen markup percentage.",
    intro: "Apply a markup percentage to the product cost to estimate a selling price. Markup is calculated on cost, which is different from gross margin calculated on the final selling price.",
    howTo: ["Enter the landed unit cost you want to use.", "Enter the markup percentage to apply to that cost.", "Review the suggested price, then account for your market, fees, and taxes."],
    useCases: ["Drafting prices for a new product range", "Applying a consistent cost-based pricing rule", "Comparing markup with gross margin"],
    fields: [
      { key: "cost", label: "Unit cost", placeholder: "0.00", type: "number", min: 0, step: 0.01 },
      { key: "markup", label: "Markup percentage", placeholder: "40", type: "number", min: 0, step: 0.01 },
    ],
    resultLabel: "Suggested selling price",
    formula: "Suggested price = unit cost × (1 + markup percentage ÷ 100).",
  },
  {
    slug: "discount-price-calculator",
    name: "Discount Price Calculator",
    category: "Pricing and profit",
    summary: "Find the sale price and customer savings for a product discount.",
    metaDescription: "Calculate a discounted retail price and customer savings from an original price and discount percentage.",
    intro: "Check a promotional price before updating a shelf label or point-of-sale offer. The result is a simple percentage discount and does not determine whether a promotion complies with local pricing rules.",
    howTo: ["Enter the original price.", "Enter the discount as a percentage from 0 to 100.", "Review the sale price and savings before publishing the offer."],
    useCases: ["Preparing a seasonal sale label", "Checking a clearance discount", "Explaining the customer saving to staff"],
    fields: [
      { key: "price", label: "Original price", placeholder: "0.00", type: "number", min: 0, step: 0.01 },
      { key: "discount", label: "Discount percentage", placeholder: "15", type: "number", min: 0, step: 0.01 },
    ],
    resultLabel: "Sale price and savings",
    formula: "Sale price = original price × (1 - discount percentage ÷ 100).",
  },
  {
    slug: "sales-tax-calculator",
    name: "Sales Tax Calculator",
    category: "Pricing and profit",
    summary: "Estimate tax added to a price or separate an included tax amount.",
    metaDescription: "Estimate sales tax on a retail price or separate included tax using a rate you provide.",
    intro: "Use a rate supplied by your accountant or tax authority to estimate a tax-inclusive or tax-exclusive total. Tax rules, exemptions, rounding, and filing obligations vary by location; this tool is not tax advice.",
    howTo: ["Enter the item amount before tax.", "Enter the applicable rate as a percentage.", "Choose whether tax is added or already included in the entered price."],
    useCases: ["Estimating a customer-facing tax-inclusive price", "Separating an included tax amount for a quick check", "Checking arithmetic with a rate confirmed for your location"],
    fields: [
      { key: "price", label: "Price amount", placeholder: "0.00", type: "number", min: 0, step: 0.01 },
      { key: "rate", label: "Tax rate percentage", placeholder: "e.g. 8.25", type: "number", min: 0, step: 0.01 },
      {
        key: "treatment",
        label: "Tax treatment",
        placeholder: "",
        type: "select",
        options: [
          { label: "Add tax to the entered price", value: "add" },
          { label: "Tax is already included", value: "included" },
        ],
      },
    ],
    resultLabel: "Estimated tax and total",
    formula: "Added tax = price × rate. Included tax is separated from a tax-inclusive amount using the rate.",
  },
  {
    slug: "reorder-point-calculator",
    name: "Reorder Point Calculator",
    category: "Stock planning",
    summary: "Estimate when to reorder using daily sales, supplier lead time, and safety stock.",
    metaDescription: "Estimate a retail inventory reorder point using average daily demand, supplier lead time, and safety stock.",
    intro: "Estimate the stock level that should trigger a replenishment order. The result uses average daily demand and lead time supplied by you; seasonal spikes, supplier delays, and minimum order quantities need separate consideration.",
    howTo: ["Calculate average units sold per day from a representative period.", "Enter the number of days between ordering and receiving stock.", "Add safety stock for uncertainty, then compare the result with your on-hand and incoming inventory."],
    useCases: ["Creating a first reorder alert for a fast-moving item", "Reviewing reorder thresholds by supplier", "Discussing lead-time risk with a store manager"],
    fields: [
      { key: "daily", label: "Average units sold per day", placeholder: "4", type: "number", min: 0, step: 0.01 },
      { key: "lead", label: "Supplier lead time (days)", placeholder: "7", type: "number", min: 0, step: 1 },
      { key: "safety", label: "Safety stock (units)", placeholder: "10", type: "number", min: 0, step: 1 },
    ],
    resultLabel: "Estimated reorder point",
    formula: "Reorder point = average daily demand × supplier lead time + safety stock.",
  },
  {
    slug: "safety-stock-calculator",
    name: "Safety Stock Calculator",
    category: "Stock planning",
    summary: "Estimate a basic safety stock buffer from usage variation and supplier lead time.",
    metaDescription: "Estimate basic retail safety stock from maximum and average daily demand and lead time variation.",
    intro: "Calculate a simple buffer for demand or supplier delays using the maximum and average daily usage and the longest and average lead time you observe. This basic method is a planning aid, not a statistical service-level forecast.",
    howTo: ["Use comparable historical periods to estimate average and peak daily demand.", "Enter average and longest observed supplier lead times.", "Review the buffer with a manager and adjust for seasonality or supplier reliability."],
    useCases: ["Planning buffers for important best sellers", "Comparing stock risk between suppliers", "Starting a discussion about service levels and cash tied up in inventory"],
    fields: [
      { key: "maxDaily", label: "Maximum daily units sold", placeholder: "8", type: "number", min: 0, step: 0.01 },
      { key: "avgDaily", label: "Average daily units sold", placeholder: "5", type: "number", min: 0, step: 0.01 },
      { key: "maxLead", label: "Maximum lead time (days)", placeholder: "12", type: "number", min: 0, step: 1 },
      { key: "avgLead", label: "Average lead time (days)", placeholder: "8", type: "number", min: 0, step: 1 },
    ],
    resultLabel: "Basic safety stock estimate",
    formula: "Safety stock = (maximum daily demand × maximum lead time) - (average daily demand × average lead time).",
  },
  {
    slug: "inventory-turnover-calculator",
    name: "Inventory Turnover Calculator",
    category: "Stock planning",
    summary: "Estimate how often average inventory was sold and replaced over a period.",
    metaDescription: "Estimate inventory turnover from cost of goods sold and average inventory value for a chosen period.",
    intro: "Compare cost of goods sold with average inventory value to estimate turnover for the period you enter. Turnover is sensitive to the period and valuation method, so compare like-for-like periods and use consistent accounting inputs.",
    howTo: ["Enter cost of goods sold for one clearly defined period.", "Enter average inventory value for that same period.", "Use the result with stock availability and margin data rather than as a target on its own."],
    useCases: ["Reviewing inventory efficiency by product group", "Comparing the same season year over year", "Identifying items that may need a closer purchasing review"],
    fields: [
      { key: "cogs", label: "Cost of goods sold for period", placeholder: "25000", type: "number", min: 0, step: 0.01 },
      { key: "average", label: "Average inventory value", placeholder: "10000", type: "number", min: 0, step: 0.01 },
      { key: "days", label: "Period length in days", placeholder: "90", type: "number", min: 1, step: 1 },
    ],
    resultLabel: "Turnover and estimated days on hand",
    formula: "Turnover = cost of goods sold ÷ average inventory value. Days on hand = period days ÷ turnover.",
  },
  {
    slug: "stocktake-variance-calculator",
    name: "Stocktake Variance Calculator",
    category: "Stock planning",
    summary: "Compare counted stock with expected stock and estimate the cost variance.",
    metaDescription: "Calculate retail stocktake quantity variance, variance percentage, and estimated unit-cost impact.",
    intro: "Compare the physical quantity counted on the shelf with the system quantity you expected to find. The cost estimate uses the unit cost you enter and helps prioritize investigation; it does not explain why a discrepancy occurred.",
    howTo: ["Enter the expected system quantity and physical counted quantity.", "Enter the current unit cost if you want an estimated value difference.", "Investigate the cause before posting any adjustment to your inventory."],
    useCases: ["Reviewing cycle-count results", "Prioritizing discrepancies for a manager", "Estimating the cost impact of a count difference"],
    fields: [
      { key: "expected", label: "Expected quantity", placeholder: "24", type: "number", min: 0, step: 1 },
      { key: "counted", label: "Counted quantity", placeholder: "22", type: "number", min: 0, step: 1 },
      { key: "cost", label: "Unit cost (optional)", placeholder: "0.00", type: "number", min: 0, step: 0.01 },
    ],
    resultLabel: "Quantity and cost variance",
    formula: "Quantity variance = counted quantity - expected quantity. Estimated cost variance = quantity variance × unit cost.",
  },
  {
    slug: "inventory-value-calculator",
    name: "Inventory Value Calculator",
    category: "Stock planning",
    summary: "Estimate the total cost value of a quantity of on-hand products.",
    metaDescription: "Estimate inventory cost value from on-hand units and unit cost for quick retail stock checks.",
    intro: "Multiply the number of units on hand by the unit cost you provide to get a simple estimated stock value. For accounting or financial statements, use your approved inventory valuation method and records.",
    howTo: ["Enter the counted or system quantity of units.", "Enter the cost per unit using a consistent cost basis.", "Repeat for each item and sum the results for a broader estimate."],
    useCases: ["Quickly valuing one shelf or product line", "Preparing a rough stock review", "Checking the arithmetic behind an inventory estimate"],
    fields: [
      { key: "quantity", label: "Quantity on hand", placeholder: "50", type: "number", min: 0, step: 0.01 },
      { key: "cost", label: "Cost per unit", placeholder: "12.50", type: "number", min: 0, step: 0.01 },
    ],
    resultLabel: "Estimated inventory cost value",
    formula: "Estimated stock value = quantity on hand × cost per unit.",
  },
  {
    slug: "unit-price-comparator",
    name: "Unit Price Comparator",
    category: "Pricing and profit",
    summary: "Compare two supplier packs by calculating cost per individual unit.",
    metaDescription: "Compare supplier pack costs using a consistent cost-per-unit calculation for shop purchasing.",
    intro: "Compare different pack sizes on a like-for-like basis by converting each supplier offer to a cost per individual unit. The lower unit cost is not automatically the better purchase if quality, expiry, freight, or minimum order quantities differ.",
    howTo: ["Enter each pack's purchase price and the number of sellable units in it.", "Compare the calculated unit costs.", "Consider delivery, wastage, quality, and cash flow before choosing a supplier."],
    useCases: ["Comparing wholesale case sizes", "Reviewing a supplier price change", "Checking whether a bulk offer reduces per-unit cost"],
    fields: [
      { key: "priceA", label: "Option A pack price", placeholder: "48.00", type: "number", min: 0, step: 0.01 },
      { key: "unitsA", label: "Option A units per pack", placeholder: "12", type: "number", min: 0.01, step: 0.01 },
      { key: "priceB", label: "Option B pack price", placeholder: "90.00", type: "number", min: 0, step: 0.01 },
      { key: "unitsB", label: "Option B units per pack", placeholder: "24", type: "number", min: 0.01, step: 0.01 },
    ],
    resultLabel: "Cost per unit comparison",
    formula: "Cost per unit = pack price ÷ sellable units in the pack.",
  },
  {
    slug: "break-even-calculator",
    name: "Retail Break-Even Calculator",
    category: "Pricing and profit",
    summary: "Estimate how many units must sell to cover fixed costs at a given contribution per unit.",
    metaDescription: "Estimate retail break-even sales volume from fixed costs, selling price, and variable unit cost.",
    intro: "Estimate the number of units needed to cover the fixed costs you enter, based on the contribution remaining after variable unit cost. This simplified estimate excludes tax, financing, mixed product baskets, and changes in costs.",
    howTo: ["Enter fixed costs for one time period.", "Enter the selling price and variable cost per unit for that period's typical sale.", "Compare the result with realistic sales capacity and consult an accountant for business planning."],
    useCases: ["Evaluating a small promotional campaign", "Checking a new product's contribution toward shop costs", "Understanding the relationship between unit margin and sales volume"],
    fields: [
      { key: "fixed", label: "Fixed costs for period", placeholder: "5000", type: "number", min: 0, step: 0.01 },
      { key: "price", label: "Selling price per unit", placeholder: "25.00", type: "number", min: 0, step: 0.01 },
      { key: "variable", label: "Variable cost per unit", placeholder: "12.00", type: "number", min: 0, step: 0.01 },
    ],
    resultLabel: "Estimated break-even units",
    formula: "Break-even units = fixed costs ÷ (selling price per unit - variable cost per unit), rounded up.",
  },
  {
    slug: "purchase-order-quantity-calculator",
    name: "Purchase Order Quantity Calculator",
    category: "Stock planning",
    summary: "Estimate an order quantity that brings stock up to a chosen target level.",
    metaDescription: "Estimate retail purchase quantity from target stock, on-hand inventory, and incoming units.",
    intro: "Calculate how many units are needed to bring available stock up to a target. This straightforward replenishment check considers on-hand and incoming quantities but does not calculate an economic order quantity or supplier pack constraints.",
    howTo: ["Choose a target quantity based on expected demand and storage capacity.", "Enter sellable on-hand units and confirmed incoming units.", "Round the result to the supplier pack size and check for committed or damaged units."],
    useCases: ["Preparing a simple supplier order draft", "Subtracting goods already on the way", "Checking a replenishment target during a stock review"],
    fields: [
      { key: "target", label: "Target stock quantity", placeholder: "100", type: "number", min: 0, step: 1 },
      { key: "onHand", label: "Sellable units on hand", placeholder: "35", type: "number", min: 0, step: 1 },
      { key: "incoming", label: "Confirmed incoming units", placeholder: "20", type: "number", min: 0, step: 1 },
    ],
    resultLabel: "Suggested order quantity",
    formula: "Suggested order = max(0, target stock - sellable stock on hand - confirmed incoming units).",
  },
  {
    slug: "sell-through-rate-calculator",
    name: "Sell-Through Rate Calculator",
    category: "Stock planning",
    summary: "Measure the share of available units sold during a defined retail period.",
    metaDescription: "Calculate product sell-through as units sold divided by units available during a retail period.",
    intro: "Use sell-through to describe the share of a product's available units that sold during a defined period. Enter a consistent definition of available units and period; the figure alone does not account for profit, replenishment, or stockouts.",
    howTo: ["Enter units sold during the period.", "Enter the total units available for sale during that same period.", "Compare products over equivalent time windows and note any stockouts."],
    useCases: ["Reviewing seasonal merchandise", "Comparing launch performance between products", "Deciding which items need a closer replenishment review"],
    fields: [
      { key: "sold", label: "Units sold in period", placeholder: "60", type: "number", min: 0, step: 1 },
      { key: "available", label: "Units available in period", placeholder: "100", type: "number", min: 0, step: 1 },
    ],
    resultLabel: "Sell-through percentage",
    formula: "Sell-through = units sold ÷ units available × 100.",
  },
  {
    slug: "average-daily-sales-calculator",
    name: "Average Daily Sales Calculator",
    category: "Stock planning",
    summary: "Convert units sold over a period into average daily demand for replenishment planning.",
    metaDescription: "Calculate average daily unit sales from a retail sales total and the number of days observed.",
    intro: "Estimate average daily unit sales over a period to help start a reorder or stock-cover discussion. Averages can hide busy days, seasonality, and days when an item was out of stock, so use a representative time range.",
    howTo: ["Enter units sold in the selected period.", "Enter the number of days in that period.", "Use the average as one input to reorder planning, not as a guaranteed forecast."],
    useCases: ["Estimating baseline product demand", "Preparing inputs for a reorder point", "Comparing sales velocity across similar periods"],
    fields: [
      { key: "sold", label: "Units sold in period", placeholder: "280", type: "number", min: 0, step: 1 },
      { key: "days", label: "Number of days", placeholder: "30", type: "number", min: 1, step: 1 },
    ],
    resultLabel: "Average units sold per day",
    formula: "Average daily sales = units sold ÷ number of days.",
  },
];

export const publicToolFaqs: Record<string, PublicToolFaq[]> = {
  "barcode-generator": [
    { question: "Which barcode format does this tool create?", answer: "It creates a CODE128 barcode, a compact format that can encode letters and numbers for internal product, shelf, and bin labels. It does not create or certify a retail UPC or EAN number." },
    { question: "Can I use the generated barcode for products sold by other retailers?", answer: "Use a barcode number assigned to your business through the appropriate GS1 organization when a trading partner or marketplace requires a globally registered identifier. This tool only turns the value you enter into a CODE128 graphic." },
  ],
  "qr-code-generator": [
    { question: "What can I encode in a shop QR code?", answer: "You can encode a product or store URL, short text, or an instruction. Keep the content concise, check that the destination is public and correct, and test the code with a phone before printing." },
    { question: "Is the text I enter uploaded to create the QR image?", answer: "No. The QR image is generated in your browser and the entered value is not sent to a QR-code service. Anyone who scans a printed QR code can still see the content encoded in it, so do not encode private information." },
  ],
  "barcode-scanner": [
    { question: "Why is camera scanning unavailable on my device?", answer: "Camera scanning depends on browser support for Barcode Detection, camera permissions, and a secure context such as HTTPS. If any of these are unavailable, enter the code manually. Some keyboard-mode scanners can fill the input, but test your device and browser setup first." },
    { question: "Does this scanner add the barcode to my inventory?", answer: "No. It only displays the value it reads in this page. The scanner does not connect to a POS catalog, change stock, or upload camera frames." },
  ],
  "sku-generator": [
    { question: "Is a generated SKU guaranteed to be unique?", answer: "No. The suggested SKU is assembled from the values you enter and is not checked against your existing catalog or another business's products. Search your records before saving it." },
    { question: "Is an SKU the same as a barcode number?", answer: "No. An SKU is an internal identifier you define for your own products and variants. A barcode is a machine-readable symbol that encodes a value; global retail identifiers may have separate registration requirements." },
  ],
  "profit-margin-calculator": [
    { question: "How is gross margin different from markup?", answer: "Gross margin divides profit by the selling price, while markup divides profit by the unit cost. For example, a product costing 60 and selling for 100 has a 40% gross margin and about a 66.67% markup." },
    { question: "Does this result include shop expenses or tax?", answer: "No. It compares only the entered selling price and unit cost. Rent, wages, payment fees, shipping, discounts, tax, and other expenses can change the actual net profit." },
  ],
  "markup-price-calculator": [
    { question: "Does markup use cost or selling price as its base?", answer: "This calculator applies the percentage to unit cost. A 40% markup on a cost of 100 produces a suggested price of 140, before any rounding or other pricing decisions." },
    { question: "Is a 40% markup the same as a 40% profit margin?", answer: "No. Markup is calculated from cost and margin is calculated from selling price. A 40% markup produces a 28.57% gross margin before other costs." },
  ],
  "discount-price-calculator": [
    { question: "How do I calculate a sale price from a percentage discount?", answer: "Enter the original price and discount percentage. The calculator subtracts the discount amount from the original price and reports both the resulting sale price and customer savings." },
    { question: "Can I enter a discount greater than 100%?", answer: "No. Discounts above 100% would produce a negative sale price, so the tool rejects them. Check your promotion rules and local pricing requirements before publishing an offer." },
  ],
  "sales-tax-calculator": [
    { question: "What is the difference between tax added and tax included?", answer: "Tax added treats the entered amount as the pre-tax price and adds the calculated tax. Tax included treats it as a tax-inclusive total and separates the estimated tax portion from that amount." },
    { question: "Can I use this result to file or report tax?", answer: "No. This is a basic estimate using the rate and treatment you enter. Local tax rules, exemptions, rounding, and reporting requirements vary; confirm the correct method with your tax authority or accountant." },
  ],
  "reorder-point-calculator": [
    { question: "What does the reorder point tell a shop?", answer: "It estimates the stock level at which replenishment should be considered, based on average daily demand during supplier lead time plus the safety-stock buffer you enter." },
    { question: "Should I subtract incoming stock before comparing with the reorder point?", answer: "Use the same stock-position definition consistently. This calculator does not subtract committed orders or add incoming stock automatically, so consider sellable on-hand quantities, confirmed deliveries, and reservations when making the decision." },
  ],
  "safety-stock-calculator": [
    { question: "What method does this safety stock calculator use?", answer: "It uses a basic maximum-versus-average demand and lead-time method: maximum daily demand times maximum lead time, less average daily demand times average lead time." },
    { question: "Is this a statistical service-level forecast?", answer: "No. It is a simple planning estimate and does not model demand distributions, target service levels, seasonality, or forecast error. Use a method suited to your business when those factors matter." },
  ],
  "inventory-turnover-calculator": [
    { question: "What does inventory turnover measure?", answer: "It estimates how many times inventory value was sold and replenished in a period by dividing cost of goods sold by average inventory value for that same period." },
    { question: "Why should I compare turnover over matching periods?", answer: "Turnover depends on the period length, costing method, and inventory valuation. Compare equivalent periods and use consistent accounting inputs to make the trend meaningful." },
  ],
  "stocktake-variance-calculator": [
    { question: "What does a negative stocktake variance mean?", answer: "A negative quantity variance means the counted quantity is below the expected quantity you entered. The estimated cost impact is the quantity difference multiplied by your unit cost." },
    { question: "Does this calculator explain why stock is missing or extra?", answer: "No. It quantifies the difference only. Review receiving, sales, returns, transfers, damage, and counting procedures in your own records to investigate the cause." },
  ],
  "inventory-value-calculator": [
    { question: "Which inventory value does this tool calculate?", answer: "It multiplies quantity on hand by the unit cost you enter to estimate stock cost value. It does not calculate retail value, taxes, depreciation, or an accounting valuation method." },
    { question: "Can I use this estimate in financial statements?", answer: "Do not use the quick estimate as a substitute for approved accounting records. Financial reporting may require a particular costing method, adjustments, and reconciliations." },
  ],
  "unit-price-comparator": [
    { question: "How does the tool compare different pack sizes?", answer: "It divides each pack's purchase price by its sellable unit count, then compares the two costs per unit. Enter equivalent units for both offers." },
    { question: "Does the lowest unit price always make the best supplier offer?", answer: "Not necessarily. Consider product quality, expiry or spoilage, delivery charges, minimum orders, payment terms, and the cash tied up in a larger pack." },
  ],
  "break-even-calculator": [
    { question: "What costs should I enter as fixed costs?", answer: "Enter the total fixed costs for the period you want to assess, such as rent or other costs that do not change directly with each unit sold. Keep the period consistent with your sales target." },
    { question: "What happens if variable cost equals or exceeds selling price?", answer: "There is no positive contribution per unit to cover fixed costs, so the tool cannot calculate a finite break-even unit count. Review the price and variable-cost assumptions." },
  ],
  "purchase-order-quantity-calculator": [
    { question: "How is the suggested order quantity calculated?", answer: "The tool subtracts sellable units on hand and confirmed incoming units from your target stock. If those quantities already meet or exceed the target, it suggests zero additional units." },
    { question: "Does this calculator optimize supplier order size?", answer: "No. It is a simple top-up calculation, not an economic order quantity or demand forecast. Adjust for supplier pack sizes, minimum orders, committed stock, storage limits, and expected demand." },
  ],
  "sell-through-rate-calculator": [
    { question: "How is retail sell-through calculated?", answer: "The tool divides units sold by units available for sale during the same period, then multiplies by 100. Use a consistent definition of availability across the products you compare." },
    { question: "Can sell-through be greater than 100%?", answer: "It can if units were replenished during the period but availability was entered as only the initial stock. Include available replenishment consistently, or define the measure to match your reporting method." },
  ],
  "average-daily-sales-calculator": [
    { question: "How do shops use average daily sales?", answer: "It converts total units sold over a selected number of days into a daily average, which can be one input to stock-cover or reorder planning." },
    { question: "How long should the sales period be?", answer: "Choose a period representative of the decision and consider seasonality, promotions, and out-of-stock days. A short or unusual period may not reflect typical demand." },
  ],
};

export function getPublicTool(slug: string): PublicTool | undefined {
  return publicTools.find((tool) => tool.slug === slug);
}

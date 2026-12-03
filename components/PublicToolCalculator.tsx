"use client";

import JsBarcode from "jsbarcode";
import QRCode from "qrcode";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { PublicTool } from "@/lib/public-tools";

type Values = Record<string, string>;
type BarcodeDetectorConstructorWithSupportedFormats = typeof window.BarcodeDetector & {
  getSupportedFormats(): Promise<string[]>;
};

function money(value: number): string {
  return new Intl.NumberFormat(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function calculate(slug: string, values: Values): string {
  const get = (key: string) => {
    const raw = values[key]?.trim();
    if (raw === undefined || raw === "") throw new Error("Complete all required fields first.");
    const number = Number(raw);
    if (!Number.isFinite(number) || number < 0) throw new Error("Enter valid non-negative numbers.");
    return number;
  };
  const units = (amount: number) => `${new Intl.NumberFormat().format(amount)} units`;

  switch (slug) {
    case "profit-margin-calculator": {
      const price = get("price");
      const cost = get("cost");
      if (price <= 0) throw new Error("Selling price must be greater than zero.");
      const profit = price - cost;
      return `Gross profit per unit: ${money(profit)}\nGross margin: ${((profit / price) * 100).toFixed(2)}%`;
    }
    case "markup-price-calculator": {
      const cost = get("cost");
      const markup = get("markup");
      return `Suggested selling price: ${money(cost * (1 + markup / 100))}\nMarkup applied: ${markup.toFixed(2)}%`;
    }
    case "discount-price-calculator": {
      const price = get("price");
      const discount = get("discount");
      if (discount > 100) throw new Error("Discount percentage cannot be greater than 100.");
      const saving = price * discount / 100;
      return `Sale price: ${money(price - saving)}\nCustomer savings: ${money(saving)}`;
    }
    case "sales-tax-calculator": {
      const price = get("price");
      const rate = get("rate");
      if (rate > 100) throw new Error("For this estimate, enter a tax rate no greater than 100%.");
      if (values.treatment === "included") {
        const net = price / (1 + rate / 100);
        return `Price before tax: ${money(net)}\nIncluded tax: ${money(price - net)}\nTax-inclusive total: ${money(price)}`;
      }
      const tax = price * rate / 100;
      return `Tax amount: ${money(tax)}\nTotal including tax: ${money(price + tax)}`;
    }
    case "reorder-point-calculator": {
      const point = get("daily") * get("lead") + get("safety");
      return `Estimated reorder point: ${units(point)}\nConsider reordering when your available stock approaches this level.`;
    }
    case "safety-stock-calculator": {
      const maximumDemand = get("maxDaily");
      const averageDemand = get("avgDaily");
      const maximumLead = get("maxLead");
      const averageLead = get("avgLead");
      if (maximumDemand < averageDemand || maximumLead < averageLead) {
        throw new Error("Maximum demand and lead time should be at least as large as their averages.");
      }
      return `Basic safety stock estimate: ${units(Math.max(0, maximumDemand * maximumLead - averageDemand * averageLead))}`;
    }
    case "inventory-turnover-calculator": {
      const cogs = get("cogs");
      const average = get("average");
      const days = get("days");
      if (average <= 0) throw new Error("Average inventory value must be greater than zero.");
      const turnover = cogs / average;
      return `Inventory turnover: ${turnover.toFixed(2)} times in ${days} days\nEstimated days on hand: ${turnover > 0 ? (days / turnover).toFixed(1) : "Not available when turnover is zero"}`;
    }
    case "stocktake-variance-calculator": {
      const variance = get("counted") - get("expected");
      const cost = get("cost");
      const expected = get("expected");
      const variancePercent = expected > 0 ? (variance / expected) * 100 : null;
      return `Quantity variance: ${variance > 0 ? "+" : ""}${units(variance)}\nVariance from expected: ${variancePercent === null ? "Not available when expected quantity is zero" : `${variancePercent.toFixed(2)}%`}\nEstimated cost impact: ${money(variance * cost)}`;
    }
    case "inventory-value-calculator":
      return `Estimated inventory cost value: ${money(get("quantity") * get("cost"))}`;
    case "unit-price-comparator": {
      const packA = get("unitsA");
      const packB = get("unitsB");
      if (packA <= 0 || packB <= 0) throw new Error("Each option must contain at least one sellable unit.");
      const unitA = get("priceA") / packA;
      const unitB = get("priceB") / packB;
      const lower = unitA === unitB ? "Both options have the same unit cost." : unitA < unitB ? "Option A has the lower unit cost." : "Option B has the lower unit cost.";
      return `Option A: ${money(unitA)} per unit\nOption B: ${money(unitB)} per unit\n${lower}`;
    }
    case "break-even-calculator": {
      const fixed = get("fixed");
      const price = get("price");
      const variable = get("variable");
      if (price <= variable) throw new Error("Selling price must be greater than variable cost to calculate break-even units.");
      return `Contribution per unit: ${money(price - variable)}\nEstimated break-even volume: ${units(Math.ceil(fixed / (price - variable)))}`;
    }
    case "purchase-order-quantity-calculator": {
      const quantity = Math.max(0, get("target") - get("onHand") - get("incoming"));
      return `Suggested order quantity: ${units(quantity)}\nCheck supplier pack sizes and any stock already committed to orders.`;
    }
    case "sell-through-rate-calculator": {
      const sold = get("sold");
      const available = get("available");
      if (available <= 0) throw new Error("Units available must be greater than zero.");
      return `Sell-through rate: ${((sold / available) * 100).toFixed(2)}%\nUnits remaining from entered availability: ${units(available - sold)}`;
    }
    case "average-daily-sales-calculator": {
      const sold = get("sold");
      const days = get("days");
      if (days <= 0) throw new Error("Number of days must be greater than zero.");
      return `Average daily sales: ${(sold / days).toFixed(2)} units per day`;
    }
    case "sku-generator": {
      const normalize = (value: string) => value
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 24);
      const parts = [values.prefix, values.product, values.variant, values.sequence]
        .map((part) => normalize(part ?? ""))
        .filter(Boolean);
      if (!parts.some((part) => part === normalize(values.product ?? ""))) {
        throw new Error("Enter a product name to create a SKU.");
      }
      return parts.join("-");
    }
    default:
      throw new Error("This tool does not have a calculator configured.");
  }
}

export function PublicToolCalculator({ tool }: { tool: PublicTool }) {
  const [values, setValues] = useState<Values>(() => Object.fromEntries(
    tool.fields.map((field) => [field.key, field.type === "select" ? field.options?.[0]?.value ?? "" : ""])
  ));
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [qrImage, setQrImage] = useState("");
  const [qrError, setQrError] = useState("");
  const [barcodeError, setBarcodeError] = useState("");
  const [scannerError, setScannerError] = useState("");
  const [scanning, setScanning] = useState(false);
  const barcodeRef = useRef<SVGSVGElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scannerActiveRef = useRef(false);

  const barcodeValue = values.value?.trim() ?? "";
  const qrValue = values.value?.trim() ?? "";

  useEffect(() => {
    if (tool.slug !== "barcode-generator" || !barcodeValue || !barcodeRef.current) return;
    try {
      JsBarcode(barcodeRef.current, barcodeValue, {
        format: "CODE128",
        displayValue: true,
        height: 90,
        margin: 16,
        lineColor: "#14251b",
        background: "#ffffff",
      });
      setBarcodeError("");
    } catch (renderError) {
      setBarcodeError(renderError instanceof Error ? renderError.message : "This value cannot be encoded as CODE128.");
    }
  }, [barcodeValue, tool.slug]);

  useEffect(() => {
    if (tool.slug !== "qr-code-generator" || !qrValue) {
      setQrImage("");
      return;
    }
    let active = true;
    void QRCode.toDataURL(qrValue, {
      errorCorrectionLevel: "M",
      margin: 2,
      width: 320,
      color: { dark: "#14251b", light: "#ffffff" },
    }).then((dataUrl) => {
      if (active) {
        setQrImage(dataUrl);
        setQrError("");
      }
    }).catch((generationError: unknown) => {
      if (active) {
        setQrImage("");
        setQrError(generationError instanceof Error ? generationError.message : "Could not generate a QR code for this text.");
      }
    });
    return () => { active = false; };
  }, [qrValue, tool.slug]);

  const stopCamera = useCallback(() => {
    scannerActiveRef.current = false;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setScanning(false);
  }, []);

  useEffect(() => () => {
    scannerActiveRef.current = false;
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  async function startCamera() {
    setScannerError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setScannerError("Camera access is not available in this browser. Use a USB/Bluetooth scanner or enter the code manually.");
      return;
    }
    const BarcodeDetector = window.BarcodeDetector;
    if (!BarcodeDetector) {
      setScannerError("This browser does not support camera barcode detection. Use a USB/Bluetooth scanner or enter the code manually.");
      return;
    }

    try {
      const requestedFormats = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code"];
      const supportedFormats = await (BarcodeDetector as BarcodeDetectorConstructorWithSupportedFormats).getSupportedFormats();
      const formats = requestedFormats.filter((format) => supportedFormats.includes(format));
      if (formats.length === 0) {
        throw new Error("This browser cannot detect supported barcode formats. Use a USB/Bluetooth scanner or enter the code manually.");
      }
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } } });
      streamRef.current = stream;
      scannerActiveRef.current = true;
      setScanning(true);
      const video = videoRef.current;
      if (!video) throw new Error("The camera preview could not be opened.");
      video.srcObject = stream;
      await video.play();
      const detector = new BarcodeDetector({ formats });
      const scan = async () => {
        if (!scannerActiveRef.current || !videoRef.current) return;
        try {
          const detections = await detector.detect(videoRef.current);
          const match = detections.find((entry) => entry.rawValue.trim());
          if (match) {
            setValues((current) => ({ ...current, manual: match.rawValue }));
            setResult(match.rawValue);
            stopCamera();
            return;
          }
        } catch (scanError) {
          setScannerError(scanError instanceof Error ? scanError.message : "Could not read the barcode. Adjust the lighting and try again.");
        }
        if (scannerActiveRef.current) window.setTimeout(() => void scan(), 220);
      };
      void scan();
    } catch (cameraError) {
      stopCamera();
      setScannerError(cameraError instanceof Error ? cameraError.message : "Could not access the camera. Check its permission in your browser.");
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    try {
      if (tool.slug === "barcode-scanner") {
        const code = values.manual?.trim();
        if (!code) throw new Error("Scan or enter a barcode value first.");
        setResult(code);
        return;
      }
      if (tool.slug === "barcode-generator" || tool.slug === "qr-code-generator") {
        if (!values.value?.trim()) throw new Error("Enter a value first.");
        setResult(values.value.trim());
        return;
      }
      setResult(calculate(tool.slug, values));
    } catch (calculationError) {
      setResult("");
      setError(calculationError instanceof Error ? calculationError.message : "Could not calculate a result.");
    }
  }

  function downloadBarcode() {
    const svg = barcodeRef.current;
    if (!svg) return;
    const blob = new Blob([svg.outerHTML], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "shop-barcode.svg";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="public-tool-workspace">
      <form className="public-tool-form" onSubmit={submit}>
        {tool.fields.map((field) => (
          <label key={field.key}>
            {field.label}
            {field.type === "select" ? (
              <select
                value={values[field.key] ?? ""}
                onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
              >
                {field.options?.map((option) => (
                  <option value={option.value} key={option.value}>{option.label}</option>
                ))}
              </select>
            ) : (
              <input
                type={field.type}
                min={field.type === "number" ? field.min ?? 0 : undefined}
                step={field.type === "number" ? field.step ?? "any" : undefined}
                required={tool.slug !== "barcode-scanner" && !(tool.slug === "sku-generator" && field.key !== "product")}
                placeholder={field.placeholder}
                value={values[field.key] ?? ""}
                onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
              />
            )}
          </label>
        ))}
        {tool.slug === "barcode-scanner" && (
          <div className="public-tool-camera">
            {!scanning ? (
              <button type="button" className="public-btn-secondary" onClick={() => void startCamera()}>Start camera</button>
            ) : (
              <button type="button" className="public-btn-secondary" onClick={stopCamera}>Stop camera</button>
            )}
            <video ref={videoRef} className={scanning ? "active" : ""} muted playsInline aria-label="Barcode camera preview" />
            {scannerError && <p className="public-tool-error" role="alert">{scannerError}</p>}
          </div>
        )}
        {tool.slug !== "barcode-generator" && tool.slug !== "qr-code-generator" && tool.slug !== "barcode-scanner" && (
          <button type="submit" className="public-btn-primary">Calculate</button>
        )}
        {tool.slug === "barcode-scanner" && (
          <button type="submit" className="public-btn-primary">Read entered barcode</button>
        )}
        {tool.slug === "barcode-generator" && <span className="public-tool-live-note">Preview updates as you type.</span>}
        {tool.slug === "qr-code-generator" && <span className="public-tool-live-note">QR preview updates as you type.</span>}
        {error && <p className="public-tool-error" role="alert">{error}</p>}
      </form>

      <div className="public-tool-output" aria-live="polite">
        <h2>{tool.resultLabel}</h2>
        {tool.slug === "barcode-generator" && (
          barcodeValue && !barcodeError
            ? <div className="public-tool-image-output"><svg ref={barcodeRef} /><button type="button" className="public-btn-secondary" onClick={downloadBarcode}>Download barcode SVG</button></div>
            : <p>{barcodeError || "Enter a product code to preview the barcode."}</p>
        )}
        {tool.slug === "qr-code-generator" && (
          qrImage
            ? <div className="public-tool-image-output"><img src={qrImage} alt={`QR code for ${qrValue}`} /><a className="public-btn-secondary" href={qrImage} download="shop-qr-code.png">Download QR code PNG</a></div>
            : <p>{qrError || "Enter text or a URL to preview a QR code."}</p>
        )}
        {tool.slug !== "barcode-generator" && tool.slug !== "qr-code-generator" && (
          <p className={result ? "public-tool-result-text" : ""}>{result || (tool.slug === "barcode-scanner" ? "Scan a code or enter its value to see the result." : "Enter your figures and calculate to see the result.")}</p>
        )}
        {barcodeError && <p className="public-tool-error" role="alert">{barcodeError}</p>}
      </div>
      <p className="public-tool-privacy">Your inputs are processed in this browser and are not saved or sent to POS for Shops.</p>
    </div>
  );
}

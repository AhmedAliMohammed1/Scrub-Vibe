"use client";

import Image from "next/image";
import Link from "next/link";
import type { Route } from "next";
import {
  BadgePercent,
  CheckCircle2,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LockKeyhole,
  Package,
  Truck,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useShop } from "@/components/store/cart-provider";
import type { CartLine } from "@/features/cart/types";
import type { Locale } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";
import { sleeveName } from "@/features/catalog/sleeves";
import {
  calculateShippingQuote,
  type ShippingGovernorateOption,
} from "@/features/shipping/types";
import { ReceiptUpload } from "@/features/checkout/receipt-upload";
import { PayFullBanner } from "@/features/checkout/pay-full-banner";
import { payFullDiscountMinor, payFullLabel, type PayFullOffer } from "@/features/promotions/pay-full";
import { toLocalPhone } from "@/features/checkout/validation";
import {
  normalizeDiscountCode,
  type DiscountPreview,
} from "@/features/promotions/types";
import type { CustomerAddress, AddressLabel } from "@/features/addresses/types";
import { CheckoutAddressSelector } from "@/features/addresses/checkout-address-selector";
import { createCustomerAddressAction } from "@/features/addresses/actions";
import {
  checkEmailExistsAction,
  claimOrderWithPasswordAction,
  createAccountAndClaimOrderAction,
} from "@/features/orders/claim-actions";
import { createClient } from "@/lib/supabase/client";
import { trackStoreEvent } from "@/lib/analytics";
import {
  isReliableCustomerName,
  normalizeCustomerName,
} from "@/features/checkout/validation";

type PaymentMethod = "cod" | "vodafone_cash" | "instapay" | "paymob";
type DepositMethod = "vodafone_cash" | "instapay";
type PaymentIconProps = { size?: number; className?: string };
type Props = {
  locale: Locale;
  otpEnabled: boolean;
  codDeposits: Record<string, number> | null;
  /** Staff allow cash on delivery with nothing paid first, for products whose deposit is 0. */
  codWithoutDeposit?: boolean;
  shippingLocations: ShippingGovernorateOption[];
  savedAddresses?: CustomerAddress[];
  isAuthenticated?: boolean;
  customerProfile?: { full_name: string | null; email: string | null } | null;
  initialDiscountCode?: string | null;
  madeToOrder?: { minDays: number; maxDays: number } | null;
  /** Came from "Buy now": pay for that pick only and leave the bag alone. */
  express?: boolean;
  /** Set while the shop takes money off for paying the whole order up front. */
  payFull?: PayFullOffer | null;
  payments: {
    paymob: boolean;
    vodafoneNumber: string | null;
    instapayAddress: string | null;
  };
};

const inputClass =
  "h-12 w-full rounded-xs border border-[var(--border-subtle)] bg-white px-4 text-base text-[var(--text-strong)] outline-none transition focus:border-[#0e7468] focus:ring-2 focus:ring-[#0e7468]/20 sm:text-sm";
const areaClass =
  "w-full rounded-xs border border-[var(--border-subtle)] bg-white px-4 py-3 text-base leading-relaxed text-[var(--text-strong)] outline-none transition focus:border-[#0e7468] focus:ring-2 focus:ring-[#0e7468]/20 sm:text-sm";
const labelClass =
  "grid min-w-0 content-start gap-1.5 text-xs font-bold text-[var(--text-muted)]";
const textButtonClass =
  "min-h-11 text-xs font-bold text-[#0e7468] underline-offset-2 hover:underline";
const paymentHelpUrl = (ar: boolean) =>
  "https://wa.me/201096733209?text=" +
  encodeURIComponent(
    ar
      ? "مرحباً سكراب فايب، أحتاج بيانات التحويل عبر فودافون كاش أو إنستاباي لطلبي."
      : "Hello Scrub Vibe, I need the Vodafone Cash or InstaPay transfer details for my order.",
  );

function synthesizePlainAddress({
  streetAddress,
  building,
  floor,
  apartment,
  landmark,
  isAr,
}: {
  streetAddress: string;
  building?: string | null;
  floor?: string | null;
  apartment?: string | null;
  landmark?: string | null;
  isAr: boolean;
}): string {
  const parts: string[] = [];
  const street = streetAddress?.trim();
  if (street) parts.push(street);

  const bldg = building?.trim();
  if (bldg) parts.push(isAr ? `عمارة/مبنى: ${bldg}` : `Bldg: ${bldg}`);

  const flr = floor?.trim();
  if (flr) parts.push(isAr ? `الدور: ${flr}` : `Floor: ${flr}`);

  const apt = apartment?.trim();
  if (apt) parts.push(isAr ? `عيادة/شقة: ${apt}` : `Apt/Clinic: ${apt}`);

  const mark = landmark?.trim();
  if (mark) parts.push(isAr ? `علامة مميزة: ${mark}` : `Landmark: ${mark}`);

  return parts.join(isAr ? "، " : ", ");
}

export function CheckoutForm({
  locale,
  payments,
  otpEnabled,
  codDeposits,
  codWithoutDeposit = false,
  shippingLocations,
  savedAddresses = [],
  isAuthenticated = false,
  customerProfile,
  initialDiscountCode,
  madeToOrder,
  express = false,
  payFull,
}: Props) {
  const ar = locale === "ar";
  const router = useRouter();
  const { cartItems: bagItems, clearCart, buyNowLines, clearBuyNow, addBuyNowToBag } = useShop();
  // Kept while the next page opens, so emptying what was bought does not blank this one.
  const [placed, setPlaced] = useState<CartLine[] | null>(null);
  const cartItems = placed ?? (express ? buyNowLines : bagItems);

  const defaultAddress =
    savedAddresses.find((a) => a.isDefault) ?? savedAddresses[0] ?? null;

  const [selectedAddressId, setSelectedAddressId] = useState<number | "new">(
    defaultAddress ? defaultAddress.id : "new",
  );
  const [saveNewAddress, setSaveNewAddress] = useState(false);
  const [newAddressLabel, setNewAddressLabel] =
    useState<AddressLabel>("clinic");

  const [customerName, setCustomerName] = useState(
    defaultAddress?.recipientName ?? customerProfile?.full_name ?? "",
  );
  const [customerNameTouched, setCustomerNameTouched] = useState(false);
  const [email, setEmail] = useState(customerProfile?.email ?? "");
  const [phone, setPhone] = useState(defaultAddress?.phone ?? "");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [verificationToken, setVerificationToken] = useState("");
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>("vodafone_cash");
  const [codDepositMethod, setCodDepositMethod] =
    useState<DepositMethod>("vodafone_cash");
  const hasGranularInitial = Boolean(
    defaultAddress &&
      (defaultAddress.building ||
        defaultAddress.floor ||
        defaultAddress.apartment ||
        defaultAddress.landmark),
  );
  const [addressMode, setAddressMode] = useState<"quick" | "detailed">(
    hasGranularInitial ? "detailed" : "quick",
  );
  const [streetAddress, setStreetAddress] = useState(
    defaultAddress?.streetAddress ?? "",
  );
  const [building, setBuilding] = useState(defaultAddress?.building ?? "");
  const [floor, setFloor] = useState(defaultAddress?.floor ?? "");
  const [apartment, setApartment] = useState(defaultAddress?.apartment ?? "");
  const [landmark, setLandmark] = useState(defaultAddress?.landmark ?? "");
  const [plainAddress, setPlainAddress] = useState(
    defaultAddress
      ? hasGranularInitial
        ? synthesizePlainAddress({
            streetAddress: defaultAddress.streetAddress,
            building: defaultAddress.building,
            floor: defaultAddress.floor,
            apartment: defaultAddress.apartment,
            landmark: defaultAddress.landmark,
            isAr: ar,
          })
        : defaultAddress.streetAddress
      : "",
  );
  const [customerNotes, setCustomerNotes] = useState("");
  const [notesOpen, setNotesOpen] = useState(false);
  const [discountOpen, setDiscountOpen] = useState(false);
  const [copiedDestination, setCopiedDestination] = useState<string | null>(null);

  const [wantAccount, setWantAccount] = useState(false);
  const [accountPassword, setAccountPassword] = useState("");
  const [showAccountPassword, setShowAccountPassword] = useState(false);
  const [accountEmailExists, setAccountEmailExists] = useState<boolean | null>(
    null,
  );
  const [checkingAccountEmail, setCheckingAccountEmail] = useState(false);

  const isEligibleAccountCheck = Boolean(
    wantAccount && email && email.includes("@"),
  );
  const effectiveAccountEmailExists = isEligibleAccountCheck
    ? accountEmailExists
    : null;

  useEffect(() => {
    if (!isEligibleAccountCheck) return;
    let active = true;
    const timer = setTimeout(() => {
      setCheckingAccountEmail(true);
      void checkEmailExistsAction(email).then((res) => {
        if (!active) return;
        setAccountEmailExists(res.exists);
        setCheckingAccountEmail(false);
      });
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [isEligibleAccountCheck, email]);

  const handleSwitchAddressMode = (nextMode: "quick" | "detailed") => {
    if (nextMode === addressMode) return;
    if (nextMode === "quick") {
      const synthesized = synthesizePlainAddress({
        streetAddress,
        building,
        floor,
        apartment,
        landmark,
        isAr: ar,
      });
      if (synthesized) {
        setPlainAddress(synthesized);
      }
    } else {
      if (!streetAddress.trim() && plainAddress.trim()) {
        setStreetAddress(plainAddress.trim());
      }
    }
    setAddressMode(nextMode);
  };

  const [governorateCode, setGovernorateCode] = useState(
    defaultAddress?.governorateCode ?? "",
  );
  const [cityCode, setCityCode] = useState(defaultAddress?.cityCode ?? "");
  const [customCity, setCustomCity] = useState(
    defaultAddress && defaultAddress.cityCode === "other"
      ? defaultAddress.city
      : "",
  );

  const handleSelectSavedAddress = (addr: CustomerAddress | "new") => {
    if (addr === "new") {
      setSelectedAddressId("new");
      setStreetAddress("");
      setBuilding("");
      setFloor("");
      setApartment("");
      setLandmark("");
      setPlainAddress("");
      setAddressMode("quick");
    } else {
      setSelectedAddressId(addr.id);
      setCustomerName(addr.recipientName);
      setCustomerNameTouched(false);
      setPhone(addr.phone);
      setGovernorateCode(addr.governorateCode);
      setCityCode(addr.cityCode);
      setCustomCity(addr.cityCode === "other" ? addr.city : "");
      setStreetAddress(addr.streetAddress);
      setBuilding(addr.building ?? "");
      setFloor(addr.floor ?? "");
      setApartment(addr.apartment ?? "");
      setLandmark(addr.landmark ?? "");
      const hasGranular = Boolean(
        addr.building || addr.floor || addr.apartment || addr.landmark,
      );
      const combined = hasGranular
        ? synthesizePlainAddress({
            streetAddress: addr.streetAddress,
            building: addr.building,
            floor: addr.floor,
            apartment: addr.apartment,
            landmark: addr.landmark,
            isAr: ar,
          })
        : addr.streetAddress;
      setPlainAddress(combined);
      setAddressMode(hasGranular ? "detailed" : "quick");
      setVerificationToken("");
      setOtpSent(false);

      const nextGov = shippingLocations.find(
        (item) => item.code === addr.governorateCode,
      );
      if (paymentMethod === "cod" && !nextGov?.zone.codEnabled) {
        setPaymentMethod("vodafone_cash");
      }
    }
  };

  const [busy, setBusy] = useState<"otp" | "verify" | "order" | null>(null);
  const [receipt, setReceipt] = useState<File | null>(null);
  const [discountInput, setDiscountInput] = useState(initialDiscountCode ?? "");
  const [discountResult, setDiscountResult] = useState<{
    preview: DiscountPreview;
    fingerprint: string;
  } | null>(null);
  const [discountBusy, setDiscountBusy] = useState(false);
  const [discountError, setDiscountError] = useState("");
  const [error, setError] = useState("");

  const hasAutoAppliedDiscountRef = useRef(false);

  useEffect(() => {
    if (
      !initialDiscountCode ||
      hasAutoAppliedDiscountRef.current ||
      !cartItems.length
    ) {
      return;
    }
    const code = normalizeDiscountCode(initialDiscountCode);
    if (!code) return;

    hasAutoAppliedDiscountRef.current = true;
    const controller = new AbortController();

    async function autoApply() {
      try {
        const response = await fetch("/api/checkout/discounts/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            code,
            phone,
            paymentMethod,
            items: cartItems.map((line) => ({
              variantId: line.variantId,
              quantity: line.quantity,
            })),
          }),
        });
        const result = (await response.json()) as DiscountPreview & {
          error?: string;
        };
        if (result && !result.error && result.code) {
          setDiscountInput(result.code);
          setDiscountResult({
            preview: result,
            fingerprint: `${cartItems.map((line) => `${line.variantId}:${line.quantity}`).join("|")}:${paymentMethod}:${phone.replace(/[^\d+]/g, "")}`,
          });
        }
      } catch {
        // Request aborted or failed
      }
    }

    void autoApply();

    return () => {
      controller.abort();
    };
  }, [initialDiscountCode, cartItems, paymentMethod, phone]);
  const subtotal = cartItems.reduce(
    (sum, line) => sum + line.price * line.quantity,
    0,
  );
  const discountFingerprint = `${cartItems.map((line) => `${line.variantId}:${line.quantity}`).join("|")}:${paymentMethod}:${phone.replace(/[^\d+]/g, "")}`;
  const appliedDiscount =
    discountResult?.fingerprint === discountFingerprint &&
    discountResult.preview.code === normalizeDiscountCode(discountInput)
      ? discountResult.preview
      : null;
  const pricingSubtotal = appliedDiscount?.discountedSubtotalMinor ?? subtotal;
  const selectedGovernorate =
    shippingLocations.find((item) => item.code === governorateCode) ?? null;
  const shippingQuote = calculateShippingQuote(
    pricingSubtotal,
    paymentMethod,
    selectedGovernorate?.zone ?? null,
  );
  const depositFor = (productId: string, cartDeposit: number | undefined) =>
    codDeposits === null ? (cartDeposit ?? 0) : (codDeposits[productId] ?? 0);
  const codDeposit = cartItems.reduce(
    (sum, line) =>
      sum + depositFor(line.productId, line.codDeposit) * line.quantity,
    0,
  );
  const productCodAvailable =
    cartItems.length > 0 &&
    (codWithoutDeposit || cartItems.every((line) => depositFor(line.productId, line.codDeposit) > 0));
  // Nothing in the bag has a deposit, so cash on delivery needs no transfer and no receipt.
  const noDeposit = codWithoutDeposit && cartItems.length > 0 && codDeposit === 0;
  const codAvailable =
    productCodAvailable && Boolean(selectedGovernorate?.zone.codEnabled);
  // Cash on delivery can stop being offered while the page is open; don't leave it chosen.
  if (paymentMethod === "cod" && !codAvailable) {
    setPaymentMethod("vodafone_cash");
    setReceipt(null);
  }

  const copy: Record<string, [string, string]> = {
    invalid_phone: [
      "Enter a valid Egyptian mobile number.",
      "أدخل رقم موبايل مصري صحيح.",
    ],
    invalid_customerName: [
      "Enter your first and last name using letters, hyphens, or apostrophes.",
      "أدخل الاسم الأول واسم العائلة باستخدام الحروف أو الشرطة أو الفاصلة العليا.",
    ],
    invalid_email: [
      "Enter a valid email address or leave it empty.",
      "أدخل بريداً إلكترونياً صحيحاً أو اتركه فارغاً.",
    ],
    invalid_governorateCode: [
      "Choose an available delivery governorate.",
      "اختر محافظة توصيل متاحة.",
    ],
    invalid_cityCode: [
      "Choose your city or select Other area.",
      "اختر المدينة أو اختر منطقة أخرى.",
    ],
    invalid_city: ["Enter your city or district.", "أدخل المدينة أو المنطقة."],
    invalid_streetAddress: [
      "Enter a complete street address (at least 5 characters).",
      "أدخل عنوان شارع كامل (٥ أحرف على الأقل).",
    ],
    invalid_codDepositMethod: [
      "Choose Vodafone Cash or InstaPay for the COD deposit.",
      "اختر فودافون كاش أو إنستاباي لدفع مقدم الطلب.",
    ],
    invalid_items: [
      "Your bag contains an unavailable item. Remove it and add it again.",
      "تحتوي الحقيبة على منتج غير متاح. احذفه وأضفه مرة أخرى.",
    ],
    too_many_requests: [
      "Too many attempts. Please wait ten minutes.",
      "محاولات كثيرة. انتظر عشر دقائق ثم حاول مجدداً.",
    ],
    otp_not_configured: [
      "Phone verification is being configured. Please contact us to order.",
      "جارٍ إعداد التحقق بالهاتف. تواصل معنا لإتمام الطلب.",
    ],
    otp_delivery_failed: [
      "The verification message could not be sent.",
      "تعذر إرسال رسالة التحقق.",
    ],
    invalid_code: [
      "That verification code is not correct.",
      "رمز التحقق غير صحيح.",
    ],
    verification_failed: [
      "Verification failed. Please request a new code.",
      "فشل التحقق. اطلب رمزاً جديداً.",
    ],
    verification_expired: [
      "Your verification expired. Please verify the phone again.",
      "انتهت صلاحية التحقق. تحقق من الهاتف مرة أخرى.",
    ],
    insufficient_stock: [
      "One of your selected items just sold out. Please review your bag.",
      "نفدت إحدى القطع المختارة. راجع حقيبتك.",
    ],
    item_unavailable: [
      "A selected colour or size is no longer available. Remove it and add a current option.",
      "اللون أو المقاس المحدد لم يعد متاحاً. احذفه واختر خياراً متاحاً.",
    ],
    cod_deposit_not_configured: [
      "Cash on delivery is not configured for one of these products. Choose another payment method.",
      "الدفع عند الاستلام غير مهيأ لأحد المنتجات. اختر طريقة دفع أخرى.",
    ],
    cod_deposit_method_required: [
      "Choose how you paid the cash-on-delivery deposit.",
      "اختر طريقة دفع مقدم الطلب.",
    ],
    payment_proof_required: [
      "Upload your transfer screenshot.",
      "ارفع صورة إيصال التحويل.",
    ],
    invalid_payment_proof: [
      "Use a JPG, PNG or WebP image up to 5 MB.",
      "استخدم صورة JPG أو PNG أو WebP بحد أقصى ٥ ميجابايت.",
    ],
    paymob_not_configured: [
      "Online payment is not available yet. Choose another method.",
      "الدفع الإلكتروني غير متاح حالياً. اختر طريقة أخرى.",
    ],
    shipping_area_unavailable: [
      "That delivery area is unavailable. Choose another area.",
      "منطقة التوصيل غير متاحة. اختر منطقة أخرى.",
    ],
    cod_unavailable_for_zone: [
      "Cash on delivery is unavailable for this delivery area.",
      "الدفع عند الاستلام غير متاح في منطقة التوصيل هذه.",
    ],
    discount_invalid: [
      "This discount code is not valid.",
      "كود الخصم غير صحيح.",
    ],
    discount_inactive: [
      "This campaign is not active right now.",
      "هذه الحملة غير نشطة حالياً.",
    ],
    discount_expired: [
      "This discount code has expired or has not started yet.",
      "انتهت صلاحية الكود أو لم يبدأ بعد.",
    ],
    discount_minimum_not_met: [
      "Your basket has not reached this code’s minimum order value.",
      "لم تصل السلة إلى الحد الأدنى لهذا الكود.",
    ],
    discount_usage_limit: [
      "This discount code has reached its usage limit.",
      "وصل كود الخصم إلى حد الاستخدام.",
    ],
    discount_customer_limit: [
      "This phone number has already used this code the maximum number of times.",
      "استخدم رقم الهاتف هذا الكود بالحد الأقصى المسموح.",
    ],
    discount_budget_exhausted: [
      "This campaign’s discount budget has been used.",
      "تم استهلاك ميزانية خصومات الحملة.",
    ],
    discount_not_applicable: [
      "This code cannot reduce this order further.",
      "لا يمكن لهذا الكود تخفيض الطلب أكثر.",
    ],
    discount_validation_failed: [
      "The code could not be checked. Please try again.",
      "تعذر التحقق من الكود. حاول مرة أخرى.",
    ],
    checkout_configuration_error: [
      "Checkout is missing its secure server connection. Please contact us while we fix it.",
      "إعداد الاتصال الآمن للدفع غير مكتمل. تواصل معنا لحين إصلاحه.",
    ],
    invalid_order: [
      "Check your details and try again.",
      "راجع بياناتك وحاول مرة أخرى.",
    ],
    proof_upload_failed: [
      "The receipt could not be uploaded. Please try again.",
      "تعذر رفع الإيصال. حاول مرة أخرى.",
    ],
    cod_deposit_changed: [
      "Cash on delivery changed. Check how you are paying and the amount, then place the order again.",
      "الدفع عند الاستلام اتغير. راجع طريقة الدفع والمبلغ وأكد الطلب تاني.",
    ],
    pay_full_changed: [
      "The pay-in-full offer has changed and the total is updated. Check it and send again. If you already transferred, message us on WhatsApp.",
      "عرض الدفع الكامل اتغير وحدّثنا الإجمالي. راجعه وابعت الطلب تاني. لو كنت حوّلت خلاص، كلّمنا على واتساب.",
    ],
    order_failed: [
      "We could not place the order. Please try again or contact us on WhatsApp.",
      "تعذر إنشاء الطلب. حاول مرة أخرى أو تواصل معنا عبر واتساب.",
    ],
  };
  const errorSummaryRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (error) errorSummaryRef.current?.focus(); }, [error]);
  const showError = (key: string) =>
    setError((copy[key] ?? copy.order_failed)[ar ? 1 : 0]);
  const showResponseError = (result: {
    error?: string;
    fields?: Record<string, string[]>;
  }) => {
    if (result.error === "invalid_order" && result.fields) {
      const firstField = Object.keys(result.fields).find(
        (field) => result.fields?.[field]?.length,
      );
      showError(firstField ? `invalid_${firstField}` : "invalid_order");
      return;
    }
    // The offer or the deposit rule on screen is out of date: fetch the current one.
    if (result.error === "pay_full_changed" || result.error === "cod_deposit_changed") router.refresh();
    showError(result.error ?? "order_failed");
  };

  async function requestOtp() {
    setBusy("otp");
    setError("");
    setVerificationToken("");
    try {
      const response = await fetch("/api/checkout/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        showError(result.error ?? "otp_delivery_failed");
        return;
      }
      setOtpSent(true);
    } catch {
      showError("otp_delivery_failed");
    } finally {
      setBusy(null);
    }
  }

  async function verifyOtp() {
    setBusy("verify");
    setError("");
    try {
      const response = await fetch("/api/checkout/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, code: otp }),
      });
      const result = (await response.json()) as {
        error?: string;
        token?: string;
      };
      if (!response.ok || !result.token) {
        showError(result.error ?? "verification_failed");
        return;
      }
      setVerificationToken(result.token);
      setOtp("");
    } catch {
      showError("verification_failed");
    } finally {
      setBusy(null);
    }
  }

  async function applyDiscount() {
    const code = normalizeDiscountCode(discountInput);
    if (!code) {
      setDiscountError(copy.discount_invalid[ar ? 1 : 0]);
      return;
    }
    setDiscountBusy(true);
    setDiscountError("");
    setDiscountResult(null);
    try {
      const response = await fetch("/api/checkout/discounts/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          phone,
          paymentMethod,
          items: cartItems.map((line) => ({
            variantId: line.variantId,
            quantity: line.quantity,
          })),
        }),
      });
      const result = (await response.json()) as DiscountPreview & {
        error?: string;
      };
      if (!response.ok || result.error) {
        setDiscountError(
          (copy[result.error ?? "discount_validation_failed"] ??
            copy.discount_validation_failed)[ar ? 1 : 0],
        );
        return;
      }
      setDiscountInput(result.code);
      setDiscountResult({ preview: result, fingerprint: discountFingerprint });
    } catch {
      setDiscountError(copy.discount_validation_failed[ar ? 1 : 0]);
    } finally {
      setDiscountBusy(false);
    }
  }

  function removeDiscount() {
    setDiscountInput("");
    setDiscountResult(null);
    setDiscountError("");
  }

  async function placeOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // React clears currentTarget after the first await, so keep the form now.
    const formElement = event.currentTarget;
    const normalizedCustomerName = normalizeCustomerName(customerName);
    if (!isReliableCustomerName(normalizedCustomerName)) {
      setCustomerName(normalizedCustomerName);
      setCustomerNameTouched(true);
      showError("invalid_customerName");
      requestAnimationFrame(() => {
        document.getElementById("customerName")?.focus();
      });
      return;
    }
    setCustomerName(normalizedCustomerName);
    if (otpEnabled && !verificationToken) {
      setError(
        ar
          ? "تحقق من رقم الهاتف أولاً."
          : "Verify your phone before placing the order.",
      );
      return;
    }
    if (cartItems.some((line) => !line.variantId)) {
      setError(
        ar
          ? "حدّث حقيبتك بإزالة المنتجات القديمة وإضافتها مرة أخرى."
          : "Refresh your bag by removing and re-adding older items.",
      );
      return;
    }
    if (wantAccount && !isAuthenticated) {
      const trimmedEmail = email.trim();
      if (!trimmedEmail || !trimmedEmail.includes("@")) {
        setError(
          ar
            ? "يرجى كتابة بريد إلكتروني صالح لإنشاء حساب أو ربط طلبك."
            : "Please enter a valid email address to register or link your account.",
        );
        return;
      }
      if (
        !accountPassword ||
        accountPassword.length < (effectiveAccountEmailExists ? 6 : 8)
      ) {
        setError(
          effectiveAccountEmailExists
            ? ar
              ? "يرجى إدخال كلمة المرور الخاصة بحسابك المسجل."
              : "Please enter your password for your existing account."
            : ar
              ? "يجب أن تكون كلمة المرور ٨ أحرف على الأقل."
              : "Password must be at least 8 characters.",
        );
        return;
      }

      if (effectiveAccountEmailExists) {
        setBusy("order");
        try {
          const supabase = createClient();
          const { error: signInErr } = await supabase.auth.signInWithPassword({
            email: trimmedEmail.toLowerCase(),
            password: accountPassword,
          });
          if (signInErr) {
            setBusy(null);
            setError(
              ar
                ? "كلمة المرور غير صحيحة. يرجى التحقق وإعادة المحاولة."
                : "Incorrect password. Please verify your password and try again.",
            );
            return;
          }
        } catch {
          // Fall through if network error
        }
      }
    }
    setBusy("order");
    setError("");
    const form = new FormData(formElement);
    const effectiveStreet =
      addressMode === "quick"
        ? plainAddress.trim()
        : ((form.get("streetAddress") as string) || streetAddress).trim();
    const effectiveBuilding =
      addressMode === "quick"
        ? ""
        : ((form.get("building") as string) || building).trim();
    const effectiveFloor =
      addressMode === "quick"
        ? ""
        : ((form.get("floor") as string) || floor).trim();
    const effectiveApartment =
      addressMode === "quick"
        ? ""
        : ((form.get("apartment") as string) || apartment).trim();
    const effectiveLandmark =
      addressMode === "quick"
        ? ""
        : ((form.get("landmark") as string) || landmark).trim();

    const payload = {
      verificationToken,
      locale,
      phone,
      customerName: normalizedCustomerName,
      email: form.get("email"),
      governorateCode,
      cityCode,
      city:
        cityCode === "other"
          ? customCity
          : (selectedGovernorate?.cities.find((item) => item.code === cityCode)
              ?.nameEn ?? ""),
      streetAddress: effectiveStreet,
      building: effectiveBuilding,
      floor: effectiveFloor,
      apartment: effectiveApartment,
      landmark: effectiveLandmark,
      customerNotes,
      paymentMethod,
      codDepositMethod: paymentMethod === "cod" && !noDeposit ? codDepositMethod : "",
        codWithoutDeposit: paymentMethod === "cod" && noDeposit,
      discountCode: appliedDiscount?.code ?? "",
      payFullDiscountMinor: appliedPayFull,
      buyNow: express,
      items: cartItems.map((line) => ({
        variantId: line.variantId,
        quantity: line.quantity,
      })),
    };
    const body = new FormData();
    body.set("order", JSON.stringify(payload));
    if (proofRequired && receipt) body.set("proof", receipt);
    let response: Response;
    let result: {
      error?: string;
      fields?: Record<string, string[]>;
      orderNumber?: string;
      trackingToken?: string;
      paymentUrl?: string | null;
      totalMinor?: number;
    };
    try {
      response = await fetch("/api/checkout/orders", { method: "POST", body });
      result = (await response.json()) as typeof result;
    } catch {
      setBusy(null);
      showError("order_failed");
      return;
    }
    setBusy(null);
    if (!response.ok || !result.orderNumber || !result.trackingToken) {
      showResponseError(result);
      return;
    }
    let accountFailed = false;
    if (
      wantAccount &&
      !isAuthenticated &&
      email &&
      accountPassword &&
      result.orderNumber &&
      result.trackingToken
    ) {
      try {
        if (effectiveAccountEmailExists) {
          const claim = await claimOrderWithPasswordAction({
            orderNumber: result.orderNumber,
            trackingToken: result.trackingToken,
            email: email.trim(),
            password: accountPassword,
            locale,
          });
          accountFailed = !claim.success;
        } else {
          const claim = await createAccountAndClaimOrderAction({
            orderNumber: result.orderNumber,
            trackingToken: result.trackingToken,
            email: email.trim(),
            password: accountPassword,
            fullName: normalizedCustomerName,
            phone: phone.trim(),
            locale,
          });
          accountFailed = !claim.success;
        }
      } catch (claimErr) {
        accountFailed = true;
        console.warn(
          "[checkout] Account registration/linking failed non-fatally",
          claimErr,
        );
      }
    }
    if (saveNewAddress && isAuthenticated) {
      const targetGov = shippingLocations.find(
        (item) => item.code === governorateCode,
      );
      const targetCity =
        cityCode === "other"
          ? customCity
          : (targetGov?.cities.find((item) => item.code === cityCode)?.nameEn ??
            "");
      createCustomerAddressAction({
        label: newAddressLabel,
        recipientName: normalizedCustomerName,
        phone: phone.trim(),
        governorateCode,
        cityCode,
        city: targetCity,
        streetAddress: effectiveStreet,
        building: effectiveBuilding || null,
        floor: effectiveFloor || null,
        apartment: effectiveApartment || null,
        landmark: effectiveLandmark || null,
        isDefault: (savedAddresses?.length ?? 0) === 0,
      }).catch((err) =>
        console.warn("[checkout] Failed to auto-save address", err),
      );
    }
    try {
      const saved = JSON.parse(
        localStorage.getItem("scrub-vibe-order-tokens") ?? "{}",
      ) as Record<string, string>;
      saved[result.orderNumber] = result.trackingToken;
      localStorage.setItem("scrub-vibe-order-tokens", JSON.stringify(saved));
    } catch {
      /* The authenticated account can still open its order. */
    }
    trackStoreEvent("purchase", {
      metadata: {
        orderNumber: result.orderNumber,
        value: result.totalMinor ?? shippingQuote?.totalMinor ?? subtotal,
        productIds: cartItems.map((item) => item.variantId),
      },
    });
    setPlaced(cartItems);
    clearBuyNow();
    if (!express) clearCart();
    if (result.paymentUrl) window.location.assign(result.paymentUrl);
    else
      router.push(
        `/${locale}/track/${result.orderNumber}?token=${encodeURIComponent(result.trackingToken)}${accountFailed ? "&account=failed" : ""}` as Route,
      );
  }

  if (express && !cartItems.length)
    return (
      <main className="mx-auto min-h-[65vh] max-w-2xl px-5 py-24 text-center">
        <Package className="mx-auto" size={36} strokeWidth={1.2} aria-hidden="true" />
        <h1 className="mt-5 text-balance font-serif text-3xl md:text-5xl">
          {ar ? "لا توجد قطعة مختارة للشراء المباشر" : "Nothing is picked to buy now"}
        </h1>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            href={`/${locale}/shop`}
            className="inline-flex min-h-12 items-center rounded-xs bg-[#073b36] px-8 text-sm font-bold text-white hover:bg-[#0e7468]"
          >
            {ar ? "تسوق الآن" : "Shop now"}
          </Link>
          {bagItems.length > 0 && (
            <Link
              href={`/${locale}/checkout`}
              className="inline-flex min-h-12 items-center rounded-xs border border-[#073b36] px-8 text-sm font-bold text-[#073b36] hover:bg-[#f0f5f3]"
            >
              {ar ? "إتمام طلب الحقيبة" : "Check out my bag"}
            </Link>
          )}
        </div>
      </main>
    );

  if (!cartItems.length)
    return (
      <main className="mx-auto min-h-[65vh] max-w-2xl px-5 py-24 text-center">
        <Package className="mx-auto" size={36} strokeWidth={1.2} />
        <h1 className="mt-5 text-balance font-serif text-3xl md:text-5xl">
          {ar ? "حقيبتك فارغة" : "Your bag is empty"}
        </h1>
        <Link
          href={`/${locale}/shop`}
          className="mt-8 inline-flex min-h-12 items-center rounded-xs bg-[#073b36] px-8 text-sm font-bold text-white hover:bg-[#0e7468]"
        >
          {ar ? "تسوق الآن" : "Shop now"}
        </Link>
      </main>
    );

  const paymentOptions: {
    id: PaymentMethod;
    title: string;
    detail?: string;
    icon: React.ComponentType<PaymentIconProps>;
    disabled?: boolean;
  }[] = [
    {
      id: "cod",
      title: ar ? "الدفع عند الاستلام" : "Cash on delivery",
      detail: codAvailable
        ? noDeposit
          ? ar
            ? "من غير عربون. ادفع لما الأوردر يوصلك."
            : "No deposit. Pay when your order arrives."
          : ar
          ? `ادفع مقدماً ${formatMoney(codDeposit, locale)} والباقي عند الاستلام.`
          : `Pay a ${formatMoney(codDeposit, locale)} deposit, then the balance on delivery.`
        : !selectedGovernorate
          ? ar
            ? "اختر المحافظة أولاً للتحقق من الإتاحة."
            : "Choose a governorate to check availability."
          : !selectedGovernorate.zone.codEnabled
            ? ar
              ? "غير متاح في منطقة التوصيل المحددة."
              : "Unavailable in the selected delivery zone."
            : ar
              ? "غير متاح حتى يحدد المسؤول مقدم كل منتج."
              : "Unavailable until every product has a deposit configured.",
      icon: Package,
      disabled: !codAvailable,
    },
    ...(payments.paymob
      ? [
          {
            id: "paymob" as const,
            title: ar ? "بطاقة أو محفظة إلكترونية" : "Card or mobile wallet",
            detail: ar
              ? "دفع آمن عبر Paymob، بما في ذلك المحافظ المتاحة."
              : "Secure Paymob checkout for cards and enabled wallets.",
            icon: CreditCard,
          },
        ]
      : []),
    {
      id: "vodafone_cash",
      title: "Vodafone Cash",
      icon: VodafoneCashIcon,
    },
    {
      id: "instapay",
      title: "InstaPay",
      icon: InstaPayIcon,
    },
  ];
  const manualPayment =
    paymentMethod === "vodafone_cash" || paymentMethod === "instapay";
  const proofRequired = manualPayment || (paymentMethod === "cod" && !noDeposit);
  const transferMethod =
    paymentMethod === "cod" ? codDepositMethod : paymentMethod;
  const configuredDestination =
    transferMethod === "vodafone_cash"
      ? payments.vodafoneNumber
      : transferMethod === "instapay"
        ? payments.instapayAddress
        : null;
  const transferDestination =
    configuredDestination && toLocalPhone(configuredDestination);
  // What paying everything now saves, and what this order gets with the method chosen.
  const payFullSaving = payFull ? payFullDiscountMinor(pricingSubtotal, payFull.percentBp) : 0;
  const appliedPayFull = paymentMethod === "cod" ? 0 : payFullSaving;
  const totalMinor = (shippingQuote?.totalMinor ?? pricingSubtotal) - appliedPayFull;
  const choosePayment = (id: PaymentMethod) => {
    // A deposit and a full payment are different amounts, so an added receipt no longer matches.
    if ((id === "cod") !== (paymentMethod === "cod")) setReceipt(null);
    setPaymentMethod(id);
  };
  const balanceMinor = Math.max(0, totalMinor - codDeposit);
  // Until an area is chosen the total has no shipping in it, so no amount is asked for yet.
  const transferAmount =
    paymentMethod === "cod"
      ? formatMoney(codDeposit, locale)
      : shippingQuote
        ? formatMoney(totalMinor, locale)
        : null;
  const nameInvalid =
    customerNameTouched && !isReliableCustomerName(customerName);
  const selectedPayment = paymentOptions.find(
    (option) => option.id === paymentMethod,
  );
  const unavailablePayment = paymentOptions.find((option) => option.disabled);
  const missingStep = !shippingQuote || !cityCode
    ? ar
      ? "اختر المحافظة والمدينة للمتابعة."
      : "Choose your governorate and city to continue."
    : otpEnabled && !verificationToken
      ? ar
        ? "تحقق من رقم الموبايل للمتابعة."
        : "Verify your mobile number to continue."
      : discountInput.trim() && !appliedDiscount
        ? ar
          ? "طبّق كود الخصم أو امسحه للمتابعة."
          : "Apply or clear the discount code to continue."
        : proofRequired && !receipt
          ? ar
            ? "أضف صورة الإيصال للمتابعة."
            : "Add your receipt screenshot to continue."
          : "";

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 md:px-10 md:py-10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-serif text-2xl text-[var(--text-strong)] md:text-4xl">
          {ar ? "إتمام الطلب" : "Checkout"}
        </h1>
        <p className="flex items-center gap-1.5 text-xs font-bold text-[#0e7468]">
          <LockKeyhole size={14} aria-hidden="true" />
          {ar ? "دفع آمن ومحمي" : "Secure checkout"}
        </p>
      </div>
      {express && bagItems.length > 0 && !placed && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 rounded-xs border border-[#0e7468]/30 bg-[#f0f5f3] px-3 text-xs">
          <p className="py-2 font-semibold text-[#073b36]">
            {ar ? "ستدفع هذا الاختيار فقط، وحقيبتك تبقى كما هي." : "You are paying for this pick only. Your bag stays as it is."}
          </p>
          <Link
            href={`/${locale}/checkout`}
            replace
            onClick={() => {
              addBuyNowToBag();
              // The amount changes, so the old receipt no longer matches it.
              setReceipt(null);
            }}
            className={`${textButtonClass} inline-flex items-center`}
          >
            {ar ? "أضفه للحقيبة وادفع الكل" : "Add it to my bag and pay for everything"}
          </Link>
        </div>
      )}
      {payFull && payFullSaving > 0 && (
        <PayFullBanner
          locale={locale}
          offer={payFull}
          savingMinor={payFullSaving}
          applied={appliedPayFull > 0}
          onPayInFull={() => choosePayment(codDepositMethod)}
          noDeposit={noDeposit}
        />
      )}
      <form
        onSubmit={placeOrder}
        className="mt-5 grid min-w-0 gap-6 sm:gap-8 lg:grid-cols-[minmax(0,1fr)_400px]"
      >
        <div className="h-fit min-w-0 divide-y divide-[var(--border-subtle)] rounded-xs border border-[var(--border-subtle)] bg-white shadow-xs">
          <section className="min-w-0 p-4 sm:p-6">
            <StepTitle step={1} title={ar ? "بيانات التواصل" : "Contact"} />
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className={labelClass}>
                {ar ? "الاسم بالكامل" : "Full name"}
                <input
                  id="customerName"
                  name="customerName"
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                  onBlur={() => {
                    setCustomerName(normalizeCustomerName(customerName));
                    setCustomerNameTouched(true);
                  }}
                  className={`${inputClass} ${nameInvalid ? "border-red-500 focus:border-red-600 focus:ring-red-500/20" : ""}`}
                  placeholder={ar ? "الاسم الأول واسم العائلة" : "First and last name"}
                  required
                  minLength={3}
                  maxLength={120}
                  autoComplete="name"
                  autoCapitalize="words"
                  aria-invalid={nameInvalid}
                  aria-describedby={nameInvalid ? "customerName-error" : undefined}
                />
                {nameInvalid && (
                  <span
                    id="customerName-error"
                    role="alert"
                    className="text-xs font-semibold leading-4 text-red-700"
                  >
                    {copy.invalid_customerName[ar ? 1 : 0]}
                  </span>
                )}
              </label>
              <div className="min-w-0">
                <label className={labelClass}>
                  {ar ? "رقم الموبايل المصري" : "Egyptian mobile number"}
                  <span className="flex gap-2">
                    <input
                      name="phone"
                      type="tel"
                      value={phone}
                      onChange={(event) => {
                        setPhone(event.target.value);
                        setError("");
                        setVerificationToken("");
                        setOtpSent(false);
                      }}
                      className={`${inputClass} min-w-0 text-start`}
                      dir="ltr"
                      inputMode="tel"
                      placeholder="01xxxxxxxxx"
                      required
                      autoComplete="tel"
                      disabled={otpEnabled && Boolean(verificationToken)}
                    />
                    {otpEnabled && (
                      <button
                        type="button"
                        onClick={requestOtp}
                        disabled={Boolean(busy) || Boolean(verificationToken)}
                        className="min-w-24 shrink-0 rounded-xs bg-[#0e7468] px-3 text-xs font-bold text-white disabled:opacity-50"
                      >
                        {busy === "otp" ? (
                          <Loader2 className="mx-auto animate-spin" size={16} />
                        ) : verificationToken ? (
                          ar ? "تم التحقق" : "Verified"
                        ) : ar ? (
                          "إرسال الرمز"
                        ) : (
                          "Send OTP"
                        )}
                      </button>
                    )}
                  </span>
                </label>
                {otpEnabled && otpSent && !verificationToken && (
                  <div className="mt-2 flex gap-2">
                    <input
                      value={otp}
                      onChange={(event) => setOtp(event.target.value)}
                      className={`${inputClass} min-w-0`}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      aria-label={ar ? "رمز التحقق" : "Verification code"}
                      placeholder={ar ? "رمز التحقق" : "Verification code"}
                      maxLength={8}
                    />
                    <button
                      type="button"
                      onClick={verifyOtp}
                      disabled={busy === "verify" || otp.length < 4}
                      className="min-w-24 shrink-0 rounded-xs border border-[#0e7468] px-3 text-xs font-bold text-[#073b36] disabled:opacity-50"
                    >
                      {busy === "verify" ? (
                        <Loader2 className="mx-auto animate-spin" size={16} />
                      ) : ar ? (
                        "تحقق"
                      ) : (
                        "Verify"
                      )}
                    </button>
                  </div>
                )}
              </div>
              <label className={`${labelClass} sm:col-span-2`}>
                {ar ? "البريد الإلكتروني (اختياري)" : "Email (optional)"}
                <input
                  name="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputClass}
                  autoComplete="email"
                />
              </label>

              {!isAuthenticated && (
                <div className="sm:col-span-2">
                  <label className="flex min-h-11 cursor-pointer select-none items-center gap-3 text-xs font-bold text-[#073b36]">
                    <input
                      type="checkbox"
                      checked={wantAccount}
                      onChange={(e) => setWantAccount(e.target.checked)}
                      className="size-4 shrink-0 accent-[#0e7468]"
                    />
                    {ar ? "أنشئ حساباً لمتابعة طلباتي" : "Create an account to track my orders"}
                  </label>

                  {wantAccount && (
                    <div className="space-y-2 rounded-xs bg-[#f4f8f6] p-3">
                      {checkingAccountEmail ? (
                        <p className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                          <Loader2 size={13} className="animate-spin text-[#0e7468]" />
                          {ar ? "جارٍ التحقق من البريد…" : "Checking account status…"}
                        </p>
                      ) : effectiveAccountEmailExists ? (
                        <p className="flex items-start gap-1.5 text-xs font-semibold text-[#073b36]">
                          <KeyRound size={13} className="mt-0.5 shrink-0 text-[#0e7468]" />
                          {ar
                            ? "لديك حساب بهذا البريد. أدخل كلمة المرور لربط الطلب به."
                            : "You already have an account with this email. Enter your password to link this order."}
                        </p>
                      ) : (
                        <p className="text-xs text-[var(--text-muted)]">
                          {ar
                            ? "اكتب بريدك الإلكتروني وكلمة مرور (٨ أحرف على الأقل). سيُربط هذا الطلب بحسابك."
                            : "Add your email and a password (8+ characters). This order is linked to your account."}
                        </p>
                      )}
                      <label className={labelClass}>
                        {effectiveAccountEmailExists
                          ? ar ? "كلمة المرور الخاصة بحسابك" : "Your account password"
                          : ar ? "تعيين كلمة مرور جديدة" : "Set a password"}
                        <span className="relative block">
                          <input
                            type={showAccountPassword ? "text" : "password"}
                            value={accountPassword}
                            onChange={(e) => setAccountPassword(e.target.value)}
                            autoComplete={effectiveAccountEmailExists ? "current-password" : "new-password"}
                            className={`${inputClass} pe-12`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowAccountPassword(!showAccountPassword)}
                            className="absolute inset-y-0 end-0 grid w-11 place-items-center text-[var(--text-muted)] hover:text-[var(--text-strong)]"
                            aria-label={
                              showAccountPassword
                                ? ar ? "إخفاء كلمة المرور" : "Hide password"
                                : ar ? "إظهار كلمة المرور" : "Show password"
                            }
                          >
                            {showAccountPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                          </button>
                        </span>
                      </label>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          <section className="min-w-0 p-4 sm:p-6">
            <StepTitle step={2} title={ar ? "عنوان التوصيل" : "Delivery"} />
            <div className="mt-4 grid grid-cols-2 gap-3">
              {isAuthenticated && (
                <div className="col-span-2 grid gap-3">
                  <CheckoutAddressSelector
                    savedAddresses={savedAddresses}
                    selectedAddressId={selectedAddressId}
                    onSelectAddress={handleSelectSavedAddress}
                    shippingLocations={shippingLocations}
                    locale={locale}
                    saveNewAddress={saveNewAddress}
                    onToggleSaveNewAddress={setSaveNewAddress}
                    newAddressLabel={newAddressLabel}
                    onSelectNewAddressLabel={setNewAddressLabel}
                  />
                </div>
              )}
              <label className={`${labelClass} col-span-2 min-[420px]:col-span-1`}>
                {ar ? "المحافظة" : "Governorate"}
                <select
                  name="governorateCode"
                  className={inputClass}
                  required
                  value={governorateCode}
                  onChange={(event) => {
                    const next = shippingLocations.find(
                      (item) => item.code === event.target.value,
                    );
                    setGovernorateCode(event.target.value);
                    setCityCode("");
                    setCustomCity("");
                    if (paymentMethod === "cod" && !next?.zone.codEnabled)
                      setPaymentMethod("vodafone_cash");
                  }}
                >
                  <option value="" disabled>
                    {ar ? "اختر المحافظة" : "Choose"}
                  </option>
                  {shippingLocations.map((item) => (
                    <option key={item.code} value={item.code}>
                      {ar ? item.nameAr : item.nameEn}
                    </option>
                  ))}
                </select>
              </label>
              <label className={`${labelClass} col-span-2 min-[420px]:col-span-1`}>
                {ar ? "المدينة / المنطقة" : "City / district"}
                <select
                  name="cityCode"
                  className={inputClass}
                  required
                  value={cityCode}
                  disabled={!selectedGovernorate}
                  onChange={(event) => {
                    setCityCode(event.target.value);
                    setCustomCity("");
                  }}
                >
                  <option value="" disabled>
                    {ar ? "اختر المدينة" : "Choose"}
                  </option>
                  {selectedGovernorate?.cities.map((city) => (
                    <option key={city.code} value={city.code}>
                      {ar ? city.nameAr : city.nameEn}
                    </option>
                  ))}
                  <option value="other">{ar ? "منطقة أخرى" : "Other area"}</option>
                </select>
              </label>
              {cityCode === "other" && (
                <label className={`${labelClass} col-span-2`}>
                  {ar ? "اكتب المدينة أو المنطقة" : "Enter city or district"}
                  <input
                    name="city"
                    className={inputClass}
                    required
                    minLength={2}
                    maxLength={100}
                    value={customCity}
                    onChange={(event) => setCustomCity(event.target.value)}
                  />
                </label>
              )}
              {selectedGovernorate && (
                <p className="col-span-2 flex items-start gap-2 text-xs font-semibold text-[#0e7468]">
                  <Truck size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>
                    {ar
                      ? `التوصيل خلال ${selectedGovernorate.zone.deliveryMinDays}–${selectedGovernorate.zone.deliveryMaxDays} أيام عمل.`
                      : `Delivery in ${selectedGovernorate.zone.deliveryMinDays}–${selectedGovernorate.zone.deliveryMaxDays} business days.`}
                    {madeToOrder &&
                      (ar
                        ? ` القطع غير الجاهزة تُصنع خلال ${madeToOrder.minDays}–${madeToOrder.maxDays} أيام قبل الشحن.`
                        : ` Pieces that are not ready are made in ${madeToOrder.minDays}–${madeToOrder.maxDays} days before shipping.`)}
                    {selectedGovernorate.zone.freeShippingThresholdMinor !== null &&
                      (ar
                        ? ` شحن أساسي مجاني من ${formatMoney(selectedGovernorate.zone.freeShippingThresholdMinor, locale)}.`
                        : ` Free base shipping from ${formatMoney(selectedGovernorate.zone.freeShippingThresholdMinor, locale)}.`)}
                  </span>
                </p>
              )}

              {addressMode === "quick" ? (
                <label className={`${labelClass} col-span-2`}>
                  <span className="flex items-center justify-between gap-2">
                    {ar ? "العنوان" : "Address"}
                    {plainAddress.length > 240 && (
                      <span className="font-mono">{plainAddress.length}/300</span>
                    )}
                  </span>
                  <textarea
                    name="streetAddress"
                    value={plainAddress}
                    onChange={(e) => setPlainAddress(e.target.value)}
                    className={`${areaClass} min-h-20`}
                    rows={2}
                    required
                    minLength={5}
                    maxLength={300}
                    autoComplete="street-address"
                    placeholder={
                      ar
                        ? "الشارع، المبنى، الدور، الشقة أو العيادة، وعلامة مميزة"
                        : "Street, building, floor, apartment or clinic, landmark"
                    }
                  />
                </label>
              ) : (
                <>
                  <label className={`${labelClass} col-span-2`}>
                    {ar ? "اسم الشارع والعنوان" : "Street address"}
                    <input
                      name="streetAddress"
                      value={streetAddress}
                      onChange={(e) => setStreetAddress(e.target.value)}
                      className={inputClass}
                      required
                      minLength={5}
                      maxLength={300}
                      placeholder={ar ? "اسم الشارع والمنطقة" : "Street name & area"}
                      autoComplete="street-address"
                    />
                  </label>
                  <label className={labelClass}>
                    {ar ? "المبنى / البرج" : "Building / Tower"}
                    <input name="building" value={building} onChange={(e) => setBuilding(e.target.value)} maxLength={50} className={inputClass} />
                  </label>
                  <label className={labelClass}>
                    {ar ? "الدور / الطابق" : "Floor"}
                    <input name="floor" value={floor} onChange={(e) => setFloor(e.target.value)} maxLength={30} className={inputClass} />
                  </label>
                  <label className={labelClass}>
                    {ar ? "العيادة / الشقة" : "Clinic / Apt"}
                    <input name="apartment" value={apartment} onChange={(e) => setApartment(e.target.value)} maxLength={30} className={inputClass} />
                  </label>
                  <label className={labelClass}>
                    {ar ? "علامة مميزة (اختياري)" : "Landmark (optional)"}
                    <input name="landmark" value={landmark} onChange={(e) => setLandmark(e.target.value)} maxLength={200} className={inputClass} />
                  </label>
                </>
              )}
              <div className="col-span-2 flex flex-wrap justify-between gap-x-4">
                <button
                  type="button"
                  onClick={() => handleSwitchAddressMode(addressMode === "quick" ? "detailed" : "quick")}
                  className={textButtonClass}
                >
                  {addressMode === "quick"
                    ? ar ? "استخدم حقولاً منفصلة" : "Use separate fields"
                    : ar ? "استخدم حقلاً واحداً" : "Use one box"}
                </button>
                {!notesOpen && !customerNotes && (
                  <button type="button" onClick={() => setNotesOpen(true)} className={textButtonClass}>
                    {ar ? "+ أضف ملاحظة" : "+ Add a note"}
                  </button>
                )}
              </div>
              {(notesOpen || customerNotes) && (
                <label className={`${labelClass} col-span-2`}>
                  {ar ? "ملاحظات على الطلب" : "Order note"}
                  <textarea
                    name="customerNotes"
                    value={customerNotes}
                    onChange={(e) => setCustomerNotes(e.target.value)}
                    className={`${areaClass} min-h-20`}
                    rows={2}
                    maxLength={1000}
                    autoFocus={notesOpen}
                  />
                </label>
              )}
            </div>
          </section>

          <section className="min-w-0 p-4 sm:p-6">
            <StepTitle step={3} title={ar ? "طريقة الدفع" : "Payment"} />
            <div
              role="radiogroup"
              aria-label={ar ? "طريقة الدفع" : "Payment method"}
              className="mt-4 grid grid-cols-2 gap-2"
            >
              {paymentOptions.map(({ id, title, icon: Icon, disabled }) => (
                <label
                  key={id}
                  className={`flex min-h-14 min-w-0 items-center gap-2.5 rounded-xs border px-3 py-2 transition focus-within:ring-2 focus-within:ring-[#0e7468]/40 ${
                    disabled
                      ? "cursor-not-allowed bg-neutral-50 opacity-50"
                      : "cursor-pointer hover:border-[#0e7468]"
                  } ${
                    paymentMethod === id
                      ? "border-[#0e7468] bg-[#f0f5f3] ring-1 ring-[#0e7468]"
                      : "border-[var(--border-subtle)]"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value={id}
                    checked={paymentMethod === id}
                    disabled={disabled}
                    onChange={() => choosePayment(id)}
                    className="sr-only"
                  />
                  <Icon size={22} className="shrink-0" />
                  <span className="min-w-0">
                    <strong className="block text-xs font-bold leading-tight text-[var(--text-strong)]">
                      {title}
                    </strong>
                    {payFullSaving > 0 && id !== "cod" && (
                      <span className="mt-1 inline-block rounded-full bg-[#0e7468] px-2 py-0.5 text-xs font-bold leading-tight text-white">
                        {ar ? `وفّر ${formatMoney(payFullSaving, locale)}` : `Save ${formatMoney(payFullSaving, locale)}`}
                      </span>
                    )}
                  </span>
                </label>
              ))}
            </div>
            {unavailablePayment && (
              <p className="mt-2 text-xs text-[var(--text-muted)]">
                {unavailablePayment.title}: {unavailablePayment.detail}
              </p>
            )}

            <div className="mt-3 grid gap-3 rounded-xs bg-[#f0f5f3] p-3 text-xs sm:p-4">
              {paymentMethod === "paymob" && (
                <p className="text-[var(--text-strong)]">{selectedPayment?.detail}</p>
              )}
              {paymentMethod === "cod" && codAvailable && noDeposit && (
                <>
                  <p className="text-[var(--text-strong)]">
                    <strong className="block text-sm">
                      {ar ? `تدفع عند الاستلام: ${formatMoney(totalMinor, locale)}` : `Pay on delivery: ${formatMoney(totalMinor, locale)}`}
                    </strong>
                    {ar
                      ? "مفيش أي تحويل دلوقتي. هنتواصل معاك نأكد الأوردر قبل التجهيز."
                      : "Nothing to transfer now. We will contact you to confirm before we prepare it."}
                  </p>
                  {payFullSaving > 0 && (
                    <button
                      type="button"
                      onClick={() => choosePayment(codDepositMethod)}
                      className="min-h-11 rounded-xs border border-dashed border-[#0e7468] bg-white px-3 py-2 text-start text-xs font-bold text-[#073b36] transition-colors hover:bg-[#f0f5f3] focus-visible:ring-2 focus-visible:ring-[#0e7468]"
                    >
                      {ar
                        ? `حوّل المبلغ كله دلوقتي ووفّر ${formatMoney(payFullSaving, locale)}`
                        : `Transfer the whole amount now and save ${formatMoney(payFullSaving, locale)}`}
                    </button>
                  )}
                </>
              )}
              {paymentMethod === "cod" && codAvailable && !noDeposit && (
                <>
                  <p className="text-[var(--text-strong)]">
                    <strong className="block text-sm">
                      {ar ? `المقدم المطلوب: ${formatMoney(codDeposit, locale)}` : `Required deposit: ${formatMoney(codDeposit, locale)}`}
                    </strong>
                    {ar ? `المتبقي عند الاستلام: ${formatMoney(balanceMinor, locale)}` : `Balance due on delivery: ${formatMoney(balanceMinor, locale)}`}
                  </p>
                  <div className="grid grid-cols-2 gap-2" role="group" aria-label={ar ? "طريقة دفع المقدم" : "Deposit payment method"}>
                    <DepositMethodButton
                      selected={codDepositMethod === "vodafone_cash"}
                      onClick={() => setCodDepositMethod("vodafone_cash")}
                      label="Vodafone Cash"
                      icon={VodafoneCashIcon}
                    />
                    <DepositMethodButton
                      selected={codDepositMethod === "instapay"}
                      onClick={() => setCodDepositMethod("instapay")}
                      label="InstaPay"
                      icon={InstaPayIcon}
                    />
                  </div>
                  {payFullSaving > 0 && (
                    <button
                      type="button"
                      onClick={() => choosePayment(codDepositMethod)}
                      className="min-h-11 rounded-xs border border-dashed border-[#0e7468] bg-white px-3 py-2 text-start text-xs font-bold text-[#073b36] transition-colors hover:bg-[#f0f5f3] focus-visible:ring-2 focus-visible:ring-[#0e7468]"
                    >
                      {ar
                        ? `حوّل المبلغ كله دلوقتي ووفّر ${formatMoney(payFullSaving, locale)} بدل العربون`
                        : `Transfer the whole amount now and save ${formatMoney(payFullSaving, locale)}`}
                    </button>
                  )}
                </>
              )}
              {proofRequired &&
                (transferDestination ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xs border border-[#0e7468]/25 bg-white p-3">
                    <p className="min-w-0 text-[var(--text-muted)]">
                      {transferAmount
                        ? ar ? `حوّل ${transferAmount} إلى` : `Transfer ${transferAmount} to`
                        : ar ? "حوّل الإجمالي إلى" : "Transfer the total to"}
                      <strong dir="ltr" className="block break-all text-start text-base text-[var(--text-strong)]">
                        {transferDestination}
                      </strong>
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard
                          ?.writeText(transferDestination)
                          .then(() => setCopiedDestination(transferDestination));
                      }}
                      className="flex min-h-11 items-center gap-1.5 rounded-xs border border-[#0e7468] px-3 font-bold text-[#073b36]"
                    >
                      {copiedDestination === transferDestination ? <CheckCircle2 size={14} /> : <Copy size={14} />}
                      <span aria-live="polite">
                        {copiedDestination === transferDestination
                          ? ar ? "تم النسخ" : "Copied"
                          : ar ? "نسخ" : "Copy"}
                      </span>
                    </button>
                  </div>
                ) : (
                  <p className="leading-relaxed text-[var(--text-strong)]">
                    {ar
                      ? "قبل التحويل، يرجى طلب تفاصيل التحويل المحدثة من فريق العمل عبر واتساب."
                      : "Before transferring, please request updated transfer details on WhatsApp."}{" "}
                    <a href={paymentHelpUrl(ar)} target="_blank" rel="noreferrer" className="font-bold text-[#0e7468] underline">
                      {ar ? "فتح محادثة واتساب" : "Open WhatsApp"}
                    </a>
                  </p>
                ))}
              {proofRequired && (
                <>
                  <ReceiptUpload
                    locale={locale}
                    label={
                      paymentMethod === "cod"
                        ? ar ? "صورة إيصال تحويل المقدم" : "Deposit transfer receipt screenshot"
                        : ar ? "صورة إيصال التحويل" : "Transfer receipt screenshot"
                    }
                    file={receipt}
                    onChange={setReceipt}
                    sending={busy === "order"}
                  />
                  <p className="text-[var(--text-muted)]">
                    {ar ? "يبدأ التجهيز بعد مراجعة الإيصال." : "We start on your order once the receipt is checked."}
                  </p>
                </>
              )}
            </div>
          </section>
        </div>

        <aside className="h-fit min-w-0 rounded-xs border border-[var(--border-subtle)] bg-white p-4 shadow-xs sm:p-6 lg:sticky lg:top-24">
          <h2 className="font-serif text-lg text-[var(--text-strong)]">
            {ar ? "ملخص الطلب" : "Order summary"}
          </h2>
          <div className="mt-2 max-h-60 divide-y divide-[var(--border-subtle)] overflow-auto pe-1">
            {cartItems.map((line) => (
              <div key={line.key} className="grid grid-cols-[44px_1fr_auto] items-center gap-3 py-2.5">
                <div className="relative aspect-[3/4] overflow-hidden rounded-xs border border-[var(--border-subtle)] bg-[#ebe9e4]">
                  <Image src={line.image.src} alt={line.image.alt[locale]} fill sizes="44px" className="object-cover" />
                </div>
                <div className="min-w-0">
                  <strong className="line-clamp-1 text-xs font-semibold text-[var(--text-strong)]">
                    {line.title[locale]}
                  </strong>
                  <p className="text-xs text-[var(--text-muted)]">
                    {line.colourName[locale]} · {line.size}{line.sleeve && ` · ${sleeveName(line.sleeve, locale)}`} · ×{line.quantity}
                  </p>
                </div>
                <strong className="text-xs font-bold text-[var(--text-strong)]">
                  {formatMoney(line.price * line.quantity, locale)}
                </strong>
              </div>
            ))}
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-1">
            {!discountOpen && !discountInput ? (
              <button type="button" onClick={() => setDiscountOpen(true)} className={`${textButtonClass} flex items-center gap-2`}>
                <BadgePercent size={15} aria-hidden="true" />
                {ar ? "لديك كود خصم؟" : "Have a discount code?"}
              </button>
            ) : (
              <div className="pt-2">
                <div className="flex gap-2">
                  <input
                    id="discount-code"
                    value={discountInput}
                    onChange={(event) => {
                      setDiscountInput(event.target.value.toUpperCase());
                      setDiscountError("");
                    }}
                    maxLength={32}
                    autoFocus={discountOpen && !initialDiscountCode}
                    aria-label={ar ? "كود الخصم" : "Discount code"}
                    className="h-11 min-w-0 flex-1 rounded-xs border border-[var(--border-subtle)] px-3 font-mono text-xs uppercase outline-none focus:border-[#0e7468] focus:ring-2 focus:ring-[#0e7468]/20"
                    placeholder={ar ? "أدخل الكود" : "ENTER CODE"}
                  />
                  {appliedDiscount ? (
                    <button type="button" onClick={removeDiscount} className="flex h-11 items-center gap-1.5 rounded-xs border border-[var(--border-subtle)] px-3 text-xs font-bold text-[var(--text-muted)] hover:text-[#a5472f]">
                      <X size={14} />
                      {ar ? "إزالة" : "Remove"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={applyDiscount}
                      disabled={discountBusy || !discountInput.trim()}
                      className="flex h-11 min-w-20 items-center justify-center rounded-xs bg-[#073b36] px-4 text-xs font-bold text-white hover:bg-[#0e7468] disabled:opacity-50"
                    >
                      {discountBusy ? <Loader2 size={15} className="animate-spin" /> : ar ? "تطبيق" : "Apply"}
                    </button>
                  )}
                </div>
                {appliedDiscount && (
                  <p className="mt-2 text-xs font-bold text-[#0e7468]">
                    {ar
                      ? `تم تطبيق ${appliedDiscount.code}: وفرت ${formatMoney(appliedDiscount.discountMinor, locale)}`
                      : `${appliedDiscount.code} applied: you save ${formatMoney(appliedDiscount.discountMinor, locale)}`}
                  </p>
                )}
                {discountResult && !appliedDiscount && (
                  <p className="mt-2 text-xs text-amber-700">
                    {ar ? "تغيرت بيانات السلة أو الدفع. أعد تطبيق الكود." : "Cart or payment changed. Please re-apply code."}
                  </p>
                )}
                {discountError && (
                  <p role="alert" className="mt-2 text-xs font-semibold text-[#a5472f]">
                    {discountError}
                  </p>
                )}
              </div>
            )}
          </div>

          <dl className="mt-2 space-y-1.5 border-t border-[var(--border-subtle)] pt-3 text-xs">
            <div className="flex justify-between text-[var(--text-muted)]">
              <dt>{ar ? "المنتجات" : "Items subtotal"}</dt>
              <dd className="font-semibold text-[var(--text-strong)]">
                {formatMoney(appliedDiscount?.subtotalMinor ?? subtotal, locale)}
              </dd>
            </div>
            {appliedDiscount && (
              <div className="flex justify-between font-bold text-[#0e7468]">
                <dt>{ar ? `خصم ${appliedDiscount.code}` : `${appliedDiscount.code} discount`}</dt>
                <dd>−{formatMoney(appliedDiscount.discountMinor, locale)}</dd>
              </div>
            )}
            {appliedPayFull > 0 && (
              <div className="flex justify-between font-bold text-[#0e7468]">
                <dt>{payFullLabel[locale]}</dt>
                <dd>−{formatMoney(appliedPayFull, locale)}</dd>
              </div>
            )}
            <div className="flex justify-between text-[var(--text-muted)]">
              <dt>{ar ? "الشحن الأساسي" : "Base shipping"}</dt>
              <dd className="font-semibold text-[var(--text-strong)]">
                {shippingQuote
                  ? shippingQuote.baseMinor
                    ? formatMoney(shippingQuote.baseMinor, locale)
                    : ar ? "مجاني" : "Free"
                  : ar ? "اختر المحافظة" : "Select governorate"}
              </dd>
            </div>
            {shippingQuote?.discountMinor ? (
              <div className="flex justify-between text-[#0e7468]">
                <dt>{ar ? "خصم الشحن" : "Shipping discount"}</dt>
                <dd>−{formatMoney(shippingQuote.discountMinor, locale)}</dd>
              </div>
            ) : null}
            {shippingQuote?.codSurchargeMinor ? (
              <div className="flex justify-between text-[var(--text-muted)]">
                <dt>{ar ? "رسوم الدفع عند الاستلام" : "COD service fee"}</dt>
                <dd className="font-semibold text-[var(--text-strong)]">
                  {formatMoney(shippingQuote.codSurchargeMinor, locale)}
                </dd>
              </div>
            ) : null}
            {paymentMethod === "cod" && codAvailable && (
              <>
                {!noDeposit && (
                  <div className="flex justify-between border-t border-dashed border-[var(--border-subtle)] pt-2 font-bold text-[#0e7468]">
                    <dt>{ar ? "المقدم المطلوب" : "Deposit due"}</dt>
                    <dd>{formatMoney(codDeposit, locale)}</dd>
                  </div>
                )}
                <div className="flex justify-between font-bold text-[#a5472f]">
                  <dt>{ar ? "المتبقي عند الاستلام" : "Due on delivery"}</dt>
                  <dd>{formatMoney(balanceMinor, locale)}</dd>
                </div>
              </>
            )}
            <div className="flex justify-between border-t border-[var(--border-subtle)] pt-3 text-base font-bold text-[var(--text-strong)]">
              <dt>{ar ? "الإجمالي الكلي" : "Total"}</dt>
              <dd>{formatMoney(totalMinor, locale)}</dd>
            </div>
          </dl>

          <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-2.5 text-xs leading-relaxed text-[var(--text-muted)]">
            <input type="checkbox" required className="size-4 shrink-0 accent-[#0e7468]" />
            <span>
              {ar
                ? "أؤكد صحة بيانات الشحن والتواصل وأوافق على سياسة الاستبدال."
                : "I confirm these delivery details and accept the store exchange policy."}
            </span>
          </label>
          {error && (
            <p
              ref={errorSummaryRef}
              tabIndex={-1}
              role="alert"
              className="mt-2 rounded-xs border border-[#a5472f]/30 bg-[#a5472f]/10 p-3 text-xs font-semibold text-[#a5472f]"
            >
              {error}
            </p>
          )}
          <button
            disabled={
              Boolean(busy) ||
              placed !== null ||
              discountBusy ||
              Boolean(discountInput.trim() && !appliedDiscount) ||
              (otpEnabled && !verificationToken) ||
              !shippingQuote ||
              !cityCode ||
              (paymentMethod === "cod" && !codAvailable) ||
              (proofRequired && !receipt)
            }
            className="mt-3 flex h-14 w-full items-center justify-center gap-2 rounded-xs bg-[#073b36] text-sm font-bold text-white shadow-xs transition hover:bg-[#0e7468] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy === "order" ? (
              <Loader2 className="animate-spin" size={17} />
            ) : (
              <LockKeyhole size={16} aria-hidden="true" />
            )}
            {ar ? "تأكيد الطلب" : "Place order"}
            {shippingQuote && ` · ${formatMoney(totalMinor, locale)}`}
          </button>
          {missingStep && (
            <p className="mt-2 text-center text-xs text-[var(--text-muted)]">{missingStep}</p>
          )}
        </aside>
      </form>
    </main>
  );
}

function StepTitle({ step, title }: { step: number; title: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-6 place-items-center rounded-full bg-[#073b36] text-xs font-bold text-white">
        {step}
      </span>
      <h2 className="font-serif text-lg text-[var(--text-strong)]">{title}</h2>
    </div>
  );
}

function DepositMethodButton({
  selected,
  onClick,
  label,
  icon: Icon,
}: {
  selected: boolean;
  onClick: () => void;
  label: string;
  icon: React.ComponentType<PaymentIconProps>;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`flex min-h-11 items-center gap-2 rounded-xs border px-3 py-2.5 text-start text-xs font-bold transition ${
        selected
          ? "border-[#0e7468] bg-[#f0f5f3] text-[#073b36]"
          : "border-[var(--border-subtle)] bg-white text-[var(--text-muted)] hover:border-[#0e7468]"
      }`}
    >
      <Icon size={20} />
      <span>{label}</span>
    </button>
  );
}

function VodafoneCashIcon({ size = 24, className }: PaymentIconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 36 36"
      width={size}
      height={size}
      className={`shrink-0 rounded-full shadow-xs ${className ?? ""}`}
    >
      <circle cx="18" cy="18" r="18" fill="#ffffff" />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M36 18c0 9.941-8.059 18-18 18S0 27.941 0 18 8.059 0 18 0c2.746 0 5.35.615 7.678 1.715-.31-.097-.796-.133-1.262-.133-3.746.013-7.877 1.615-10.892 4.112-3.09 2.565-5.509 6.88-5.497 11.361.021 6.778 5.167 11 10.113 10.983 6.11-.02 9.722-5.04 9.706-9.615-.015-4.576-2.503-7.883-7.984-9.218a1.871 1.871 0 0 1-.022-.293c-.011-3.456 2.592-6.502 5.864-7.185C31.791 4.614 36 10.816 36 18z"
        fill="#e60000"
      />
    </svg>
  );
}

function InstaPayIcon({ size = 24, className }: PaymentIconProps) {
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-white p-0.5 shadow-xs ${className ?? ""}`}
      style={{ width: size, height: size }}
    >
      <Image
        src="/images/payments/instapay.png"
        alt="InstaPay"
        width={size}
        height={size}
        className="size-full object-contain"
        unoptimized
      />
    </span>
  );
}

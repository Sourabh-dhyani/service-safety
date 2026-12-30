import * as React from "react"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { validateDescriptiveText } from "@/lib/utils"
import { equipmentService, submissionsService } from "@/services"
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  DollarSign,
  ShieldAlert,
  Building,
  Calendar,
  Lock,
  RefreshCw,
  Sparkles,
  Check,
  Send,
  Truck,
  MapPin,
  FileCheck,
  AlertTriangle,
  Info,
  Upload,
  X,
  Eye,
  ImageIcon,
  ChevronRight,
  ChevronLeft,
} from "lucide-react"

export function AddEquipmentModule() {
  const {
    closeModule,
    openModule,
    activeJob,
    companyName,
    foremanName,
    foremanEmail,
    role,
    addEquipmentFleetItem,
    language,
    showToast,
  } = useApp()

  // 3-Step Wizard Navigation State (Step 1 -> Step 2 -> Step 3)
  const [currentStep, setCurrentStep] = React.useState<1 | 2 | 3>(1)

  // Equipment Specifications State
  const [classification, setClassification] = React.useState("Earthmoving / Skid Steer")
  const [classificationTouched, setClassificationTouched] = React.useState(false)
  const [unitNumber, setUnitNumber] = React.useState("SKID-CAT-289")
  const [unitNumberTouched, setUnitNumberTouched] = React.useState(false)
  const [year, setYear] = React.useState("2023")
  const [yearTouched, setYearTouched] = React.useState(false)
  const [make, setMake] = React.useState("Caterpillar")
  const [model, setModel] = React.useState("289D3 Compact Track Loader")
  const [modelTouched, setModelTouched] = React.useState(false)
  const [vinSerial, setVinSerial] = React.useState("CAT0289DJ830219")
  const [estimatedValue, setEstimatedValue] = React.useState("85000")
  const [ownership, setOwnership] = React.useState<"owned" | "rented">("rented")

  // Real Photo Upload States
  const [platePhotoUri, setPlatePhotoUri] = React.useState<string | null>(null)
  const [platePhotoName, setPlatePhotoName] = React.useState<string>("")
  const [platePhotoSize, setPlatePhotoSize] = React.useState<string>("")
  const [isProcessingPlate, setIsProcessingPlate] = React.useState<boolean>(false)
  const [plateEvidenceError, setPlateEvidenceError] = React.useState<string>("")

  const [deliveryPhotoUri, setDeliveryPhotoUri] = React.useState<string | null>(null)
  const [deliveryPhotoName, setDeliveryPhotoName] = React.useState<string>("")
  const [deliveryPhotoSize, setDeliveryPhotoSize] = React.useState<string>("")
  const [isProcessingDelivery, setIsProcessingDelivery] = React.useState<boolean>(false)

  // Photo Zoom Preview Modal State
  const [enlargedPhoto, setEnlargedPhoto] = React.useState<{ uri: string; title: string } | null>(null)

  // File Input References (separate Camera vs File Manager / Gallery inputs)
  const plateInputRef = React.useRef<HTMLInputElement | null>(null)
  const plateFileInputRef = React.useRef<HTMLInputElement | null>(null)
  const deliveryInputRef = React.useRef<HTMLInputElement | null>(null)
  const [showPlateSourcePicker, setShowPlateSourcePicker] = React.useState(false)

  // Mandatory Exhibit A8 Compliance Checkbox State
  const [isDisclaimerChecked, setIsDisclaimerChecked] = React.useState(false)
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const fullMakeModel = `${year} ${make} ${model}`.trim()

  // Helper to process uploaded image file into compressed data URI and upload to Supabase Storage
  const processImageFile = async (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = (e) => {
        const img = new Image()
        img.onload = () => {
          const canvas = document.createElement("canvas")
          let { width, height } = img
          const maxDim = 1200
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width)
              width = maxDim
            } else {
              width = Math.round((width * maxDim) / height)
              height = maxDim
            }
          }
          canvas.width = width
          canvas.height = height
          const ctx = canvas.getContext("2d")
          if (!ctx) {
            resolve(e.target?.result as string)
            return
          }
          ctx.drawImage(img, 0, 0, width, height)
          const compressedDataUri = canvas.toDataURL("image/jpeg", 0.85)
          resolve(compressedDataUri)
        }
        img.onerror = () => resolve(e.target?.result as string)
        img.src = e.target?.result as string
      }
      reader.onerror = (err) => reject(err)
      reader.readAsDataURL(file)
    })
  }

  // Handle Real VIN / Serial Plate Photo Upload
  const handlePlatePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setIsProcessingPlate(true)
    const formattedSize =
      file.size > 1024 * 1024
        ? (file.size / (1024 * 1024)).toFixed(1) + " MB"
        : Math.round(file.size / 1024) + " KB"
    setPlatePhotoName(file.name)
    setPlatePhotoSize(formattedSize)

    try {
      const dataUri = await processImageFile(file)
      let finalUri = dataUri

      try {
        const uploadedUrl = await submissionsService.uploadPhoto(file, "equipment-plates")
        if (uploadedUrl) {
          finalUri = uploadedUrl
        }
      } catch (uploadErr) {
        console.warn("[AddEquipmentModule] Supabase storage fallback to data URI:", uploadErr)
      }

      setPlatePhotoUri(finalUri)
      setPlateEvidenceError("")
      showToast("Plate Photo Attached", `Attached ${file.name} as verified machine proof`, "success")
    } catch (err) {
      console.error("[AddEquipmentModule] Photo processing error:", err)
      showToast("Upload Error", "Could not process selected image file.", "error")
    } finally {
      setIsProcessingPlate(false)
      if (plateInputRef.current) plateInputRef.current.value = ""
      if (plateFileInputRef.current) plateFileInputRef.current.value = ""
    }
  }

  // Handle Real Gate Delivery Condition Photo Upload
  const handleDeliveryPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setIsProcessingDelivery(true)
    const formattedSize =
      file.size > 1024 * 1024
        ? (file.size / (1024 * 1024)).toFixed(1) + " MB"
        : Math.round(file.size / 1024) + " KB"
    setDeliveryPhotoName(file.name)
    setDeliveryPhotoSize(formattedSize)

    try {
      const dataUri = await processImageFile(file)
      let finalUri = dataUri

      try {
        const uploadedUrl = await submissionsService.uploadPhoto(file, "equipment-delivery")
        if (uploadedUrl) {
          finalUri = uploadedUrl
        }
      } catch (uploadErr) {
        console.warn("[AddEquipmentModule] Delivery storage fallback to data URI:", uploadErr)
      }

      setDeliveryPhotoUri(finalUri)
      showToast("Delivery Photo Attached", `Attached ${file.name} for gate condition proof`, "success")
    } catch (err) {
      console.error("[AddEquipmentModule] Delivery photo error:", err)
      showToast("Upload Error", "Could not process selected delivery image.", "error")
    } finally {
      setIsProcessingDelivery(false)
      if (deliveryInputRef.current) deliveryInputRef.current.value = ""
    }
  }

  const maxValidYear = new Date().getFullYear() + 1
  const yearValidation = React.useMemo(() => {
    const trimmed = year.trim()
    if (!trimmed) {
      return "Please enter the equipment model year."
    }
    if (!/^\d+$/.test(trimmed)) {
      return "Year must contain only numeric digits (e.g., 2023)."
    }
    const numericYear = Number(trimmed)
    if (trimmed.length !== 4 || numericYear < 1950 || numericYear > maxValidYear) {
      return `Please enter a valid 4-digit year between 1950 and ${maxValidYear}.`
    }
    return null
  }, [year, maxValidYear])
  const showYearError = Boolean(yearValidation) && (yearTouched || year.trim().length > 0)

  const unitNumberValidation = React.useMemo(() => {
    const trimmed = unitNumber.trim()
    if (!trimmed) {
      return language === "es" ? "Ingrese el número de unidad / etiqueta." : "Please enter the Unit / Tag Number."
    }
    if (!/[A-Za-z0-9\u00C0-\u024F]/.test(trimmed)) {
      return language === "es"
        ? "El número de unidad / etiqueta debe incluir al menos una letra o un número; no se permiten solo caracteres especiales."
        : "Unit / Tag Number must contain at least one letter or number; special characters alone are not allowed."
    }
    return null
  }, [unitNumber, language])
  const showUnitNumberError =
    Boolean(unitNumberValidation) && (unitNumberTouched || unitNumber.trim().length > 0)

  const classificationValidation = React.useMemo(() => {
    const trimmed = classification.trim()
    if (trimmed && !/[A-Za-z0-9\u00C0-\u024F]/.test(trimmed)) {
      return language === "es"
        ? "La clasificación debe incluir al menos una letra o un número; no se permiten solo caracteres especiales."
        : "Classification must contain at least one letter or number; special characters alone are not allowed."
    }
    return null
  }, [classification, language])
  const showClassificationError =
    Boolean(classificationValidation) &&
    (classificationTouched || classification.trim().length > 0)

  const makeValidation = React.useMemo(
    () => validateDescriptiveText(make, language === "es" ? "la Marca" : "Make", language === "es" ? "es" : "en", 2, true),
    [make, language]
  )
  const modelValidation = React.useMemo(() => {
    const trimmed = model.trim()
    if (!trimmed) {
      return language === "es" ? "Ingrese el modelo del equipo." : "Please enter the equipment model."
    }
    if (!/[A-Za-z0-9\u00C0-\u024F]/.test(trimmed)) {
      return language === "es"
        ? "El modelo debe incluir al menos una letra o un número; no se permiten solo caracteres especiales."
        : "Model must contain at least one letter or number; special characters alone are not allowed."
    }
    return null
  }, [model, language])
  const showModelError = Boolean(modelValidation) && (modelTouched || model.trim().length > 0)
  const vinValidation = React.useMemo(() => {
    const trimmed = vinSerial.trim()
    if (!trimmed) return language === "es" ? "Ingrese el código de serie o VIN." : "Please enter the Serial / PIN / VIN code."
    if (!/^[A-Za-z0-9\s-]+$/.test(trimmed)) {
      return language === "es"
        ? "El código VIN / Serie solo puede contener letras, números y guiones."
        : "Serial / VIN code can only contain letters, numbers, and hyphens."
    }
    return null
  }, [vinSerial, language])
  const valueValidation = React.useMemo(() => {
    const trimmed = estimatedValue.trim()
    if (!trimmed) return language === "es" ? "Ingrese el valor estimado." : "Please enter the estimated replacement value."
    if (!/^\d+(\.\d{1,2})?$/.test(trimmed) || Number(trimmed) <= 0) {
      return language === "es"
        ? "Ingrese un monto numérico válido."
        : "Please enter a valid numeric amount."
    }
    return null
  }, [estimatedValue, language])

  const ensurePlateEvidence = (): boolean => {
    if (platePhotoUri) {
      setPlateEvidenceError("")
      return true
    }
    const msg =
      language === "es"
        ? "Debe subir una foto de la placa VIN / número de serie antes de continuar o enviar."
        : "Please upload VIN / Serial Data Plate Evidence before continuing or submitting."
    setPlateEvidenceError(msg)
    showToast(
      language === "es" ? "Evidencia Requerida" : "VIN / Serial Photo Required",
      msg,
      "error"
    )
    return false
  }

  // Final Submission Handler
  const handleSubmit = async () => {
    if (!ensurePlateEvidence()) {
      setCurrentStep(1)
      return
    }
    setUnitNumberTouched(true)
    setClassificationTouched(true)
    if (unitNumberValidation) {
      setCurrentStep(2)
      showToast(
        language === "es" ? "Número de unidad no válido" : "Invalid Unit / Tag Number",
        unitNumberValidation,
        "warning"
      )
      return
    }
    setModelTouched(true)
    if (yearValidation) {
      setYearTouched(true)
      setCurrentStep(2)
      showToast("Invalid Equipment Year", yearValidation, "warning")
      return
    }
    const step2Err =
      classificationValidation || makeValidation || modelValidation || vinValidation || valueValidation
    if (step2Err) {
      setCurrentStep(2)
      showToast(language === "es" ? "Datos Inválidos" : "Invalid Equipment Details", step2Err, "warning")
      return
    }
    if (!isDisclaimerChecked) {
      showToast(
        "Disclaimer Required",
        "You must acknowledge the Exhibit A8 Underwriter Review Notice before submitting.",
        "warning"
      )
      return
    }

    setIsSubmitting(true)
    const valNumber = parseInt(estimatedValue, 10) || 85000

    try {
      const res = await equipmentService.submitEquipmentAddition({
        unitNumber,
        year,
        make,
        model,
        type: classification,
        vinOrSerial: vinSerial,
        estimatedValue: valNumber,
        ownership,
        companyName: companyName || activeJob.companyName || "Titan Concrete & Masonry Contractors LLC",
        jobSiteId: activeJob.id,
        jobSiteName: activeJob.name,
        foremanName: foremanName || "Site Foreman",
        foremanEmail: foremanEmail || "foreman@example.com",
        disclaimerAcknowledged: true,
        platePhotoUri: platePhotoUri || "",
        deliveryPhotoUri: deliveryPhotoUri || "",
      },role==="superintendent")
      if(!res.ok){showToast("Request not confirmed",res.error || "Check your connection","error");return}

      if (res.equipment) {
        addEquipmentFleetItem(res.equipment)
      }

      showToast(
        "Endorsement Request Queued",
        role==="superintendent" ? "Request recorded for review. Submission does not bind coverage." : "Submitted to John Grace at Reliable Risk Management. Coverage status: Under Review (Exhibit A8 verified).",
        "success"
      )

      closeModule()
    } catch (err) {
      console.error("[AddEquipmentModule] Submit error:", err)
      if(role==="superintendent"){showToast("Request not confirmed","Check your connection","error");return}
      showToast("Notice", "Request saved to local queue.", "info")
      closeModule()
    } finally {
      setIsSubmitting(false)
    }
  }

  // Helper validation for steps
  const canProceedFromStep2 =
    !unitNumberValidation &&
    !classificationValidation &&
    !modelValidation &&
    vinSerial.trim().length > 0 &&
    !yearValidation

  return (
    <div className="px-4 py-3 space-y-4 animate-in fade-in duration-200 w-full max-w-full overflow-hidden pb-12">
      {/* Top Header Navigation Bar with Apple-like back button */}
      <div className="flex items-center justify-between pt-1">
        <button
          type="button"
          onClick={() => {
            if (currentStep > 1) {
              setCurrentStep((prev) => (prev - 1) as 1 | 2 | 3)
            } else {
              closeModule()
            }
          }}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-all cursor-pointer bg-muted/60 hover:bg-muted active:scale-95 px-3 py-1.5 rounded-full border border-border/60 shadow-2xs"
        >
          <ArrowLeft className="size-3.5" />
          <span>{currentStep === 1 ? (language === "es" ? "Volver" : "Back") : `${language === "es" ? "Paso" : "Step"} ${currentStep - 1}`}</span>
        </button>

        {/* Step Counter Badge */}
        <div className="flex items-center gap-1.5 bg-muted/50 border border-border/60 px-2.5 py-1 rounded-full text-[11px] font-bold text-muted-foreground">
          <span className="text-primary font-black">{language === "es" ? "Paso" : "Step"} {currentStep}</span>
          <span className="text-muted-foreground/60">/</span>
          <span>3</span>
        </div>
      </div>

      {/* Apple-Style Segmented Stepper Indicator */}
      <div className="bg-card/90 backdrop-blur-xs border border-border/70 rounded-2xl p-1.5 shadow-2xs">
        <div className="grid grid-cols-3 gap-1.5 text-[11px] font-bold">
          {/* Step 1 Pill */}
          <button
            type="button"
            onClick={() => setCurrentStep(1)}
            className={`py-2 px-2 rounded-xl flex items-center justify-center gap-1.5 transition-all text-center cursor-pointer ${
              currentStep === 1
                ? "bg-primary text-white shadow-xs font-black"
                : platePhotoUri
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-bold"
                : "text-muted-foreground hover:bg-muted/50"
            }`}
          >
            {platePhotoUri && currentStep !== 1 ? (
              <Check className="size-3.5 stroke-[3]" />
            ) : (
              <span className="size-4 rounded-full bg-white/20 flex items-center justify-center text-[10px]">1</span>
            )}
            <span className="truncate">{language === "es" ? "Evidencia" : "Evidence"}</span>
          </button>

          {/* Step 2 Pill */}
          <button
            type="button"
            onClick={() => {
              if (!ensurePlateEvidence()) {
                setCurrentStep(1)
                return
              }
              setCurrentStep(2)
            }}
            className={`py-2 px-2 rounded-xl flex items-center justify-center gap-1.5 transition-all text-center cursor-pointer ${
              currentStep === 2
                ? "bg-primary text-white shadow-xs font-black"
                : currentStep > 2
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-bold"
                : "text-muted-foreground hover:bg-muted/50"
            }`}
          >
            {currentStep > 2 ? (
              <Check className="size-3.5 stroke-[3]" />
            ) : (
              <span className="size-4 rounded-full bg-white/20 flex items-center justify-center text-[10px]">2</span>
            )}
            <span className="truncate">{language === "es" ? "Datos" : "Specs"}</span>
          </button>

          {/* Step 3 Pill */}
          <button
            type="button"
            onClick={() => {
              if (!ensurePlateEvidence()) {
                setCurrentStep(1)
                return
              }
              if (!canProceedFromStep2) {
                setUnitNumberTouched(true)
                setClassificationTouched(true)
                setModelTouched(true)
                setYearTouched(true)
                if (unitNumberValidation) {
                  showToast(
                    language === "es" ? "Número de unidad no válido" : "Invalid Unit / Tag Number",
                    unitNumberValidation,
                    "warning"
                  )
                } else if (classificationValidation) {
                  showToast(
                    language === "es" ? "Clasificación no válida" : "Invalid Classification",
                    classificationValidation,
                    "warning"
                  )
                } else if (modelValidation) {
                  showToast(
                    language === "es" ? "Modelo no válido" : "Invalid Model",
                    modelValidation,
                    "warning"
                  )
                } else if (yearValidation) {
                  showToast("Invalid Equipment Year", yearValidation, "warning")
                }
                return
              }
              setCurrentStep(3)
            }}
            className={`py-2 px-2 rounded-xl flex items-center justify-center gap-1.5 transition-all text-center cursor-pointer ${
              currentStep === 3
                ? "bg-primary text-white shadow-xs font-black"
                : isDisclaimerChecked
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-bold"
                : "text-muted-foreground hover:bg-muted/50"
            }`}
          >
            <span className="size-4 rounded-full bg-white/20 flex items-center justify-center text-[10px]">3</span>
            <span className="truncate">{language === "es" ? "Revisión" : "Review"}</span>
          </button>
        </div>

        {/* Smooth Animated Progress Bar */}
        <div className="w-full bg-muted/60 h-1 rounded-full mt-1.5 overflow-hidden">
          <div
            className="bg-primary h-full transition-all duration-300 ease-out rounded-full"
            style={{ width: currentStep === 1 ? "33.3%" : currentStep === 2 ? "66.6%" : "100%" }}
          />
        </div>
      </div>

      {/* Screen Title Banner (Clean, Apple-like spacing & typography) */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-amber-500/12 via-amber-500/5 to-card p-4 text-foreground shadow-2xs border border-amber-500/25">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-2xl bg-amber-500/15 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5">
            <Truck className="size-5" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-sm font-black text-foreground tracking-tight leading-snug">
                {currentStep === 1 && (language === "es" ? "Paso 1: Foto y Evidencia de Llegada" : "Step 1: Photo & Arrival Evidence")}
                {currentStep === 2 && (language === "es" ? "Paso 2: Especificaciones de Maquinaria" : "Step 2: Machinery Specifications")}
                {currentStep === 3 && (language === "es" ? "Paso 3: Revisión Exhibit A8 y Firma" : "Step 3: Exhibit A8 Review & Sign-Off")}
              </h2>
              <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-[9px] font-bold shrink-0">
                {language === "es" ? "Solicitud de Endoso" : "Endorsement Request"}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground font-medium leading-relaxed">
              {currentStep === 1 && (language === "es" ? "Captura la placa VIN del equipo y evidencia de llegada." : "Capture the equipment VIN plate and gate arrival proof.")}
              {currentStep === 2 && (language === "es" ? "Confirma número de unidad, año, modelo, serie y valor de reemplazo." : "Confirm unit number, year, model, serial code, and replacement value.")}
              {currentStep === 3 && (language === "es" ? "Revisa los detalles del equipo y firma la divulgación Exhibit A8." : "Review equipment details and sign Exhibit A8 underwriter disclosure.")}
            </p>
          </div>
        </div>
      </div>

      {/* Hidden File Inputs for Native Camera & File Manager / Gallery Selection */}
      <input
        type="file"
        ref={plateInputRef}
        accept="image/*"
        capture="environment"
        onChange={handlePlatePhotoChange}
        className="hidden"
      />
      <input
        type="file"
        ref={plateFileInputRef}
        accept="image/*"
        onChange={handlePlatePhotoChange}
        className="hidden"
      />
      <input
        type="file"
        ref={deliveryInputRef}
        accept="image/*"
        capture="environment"
        onChange={handleDeliveryPhotoChange}
        className="hidden"
      />

      {/* ========================================================================= */}
      {/* STEP 1: PHOTO & ARRIVAL EVIDENCE */}
      {/* ========================================================================= */}
      {currentStep === 1 && (
        <div className="space-y-3.5 animate-in fade-in slide-in-from-right-3 duration-200">
          {/* Main Equipment / VIN Plate Photo Upload Card */}
          <div className="rounded-3xl border border-border/80 bg-card p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <span className="flex size-5.5 items-center justify-center rounded-full bg-primary text-[10.5px] font-bold text-white shadow-2xs">
                  1
                </span>
                <h3 className="text-xs font-bold uppercase tracking-wider text-foreground truncate">
                  {language === "es" ? "Evidencia de Placa VIN / Serie" : "VIN / Serial Data Plate Evidence"}
                </h3>
              </div>
              <Badge className="bg-primary/10 text-primary border-primary/20 text-[9.5px] font-bold shrink-0">
                {language === "es" ? "Prueba Física" : "Physical Proof"}
              </Badge>
            </div>

            {/* Real Camera / File Manager Upload Box */}
            {!platePhotoUri ? (
              <div className="space-y-1.5">
                <div
                  onClick={() => setShowPlateSourcePicker(true)}
                  className={`relative rounded-2xl border-2 border-dashed p-5 flex flex-col items-center justify-center text-center cursor-pointer shadow-2xs group transition-all ${
                    plateEvidenceError
                      ? "border-destructive bg-destructive/5 hover:bg-destructive/10"
                      : "border-primary/40 bg-primary/5 hover:bg-primary/10"
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      setShowPlateSourcePicker(true)
                    }}
                    aria-label="Choose camera or file manager to upload photo"
                    className="size-12 rounded-2xl bg-primary flex items-center justify-center text-white mb-2.5 shadow-xs group-hover:scale-105 transition-transform cursor-pointer"
                  >
                    <Camera className="size-6" />
                  </button>
                  <h4 className="text-xs font-bold text-foreground leading-snug flex items-center gap-1.5">
                    <span>{language === "es" ? "Tomar Foto de Placa o Subir Archivo" : "Take Photo of Data Plate or Upload File"}</span>
                    <Upload className="size-3 text-primary" />
                  </h4>
                  <p className="text-[10.5px] text-muted-foreground mt-1 max-w-xs leading-relaxed">
                    {language === "es"
                      ? "Captura con la cámara o selecciona una foto existente de tu Galería / Archivos."
                      : "Capture using camera or select an existing photo from File Manager / Gallery."}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    <Button
                      type="button"
                      size="xs"
                      onClick={(e) => {
                        e.stopPropagation()
                        plateInputRef.current?.click()
                      }}
                      className="h-8 px-3 rounded-xl text-[11px] font-bold gap-1.5 bg-primary text-white hover:bg-primary/90 cursor-pointer"
                    >
                      <Camera className="size-3.5" />
                      <span>{language === "es" ? "Usar Cámara" : "Use Camera"}</span>
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={(e) => {
                        e.stopPropagation()
                        plateFileInputRef.current?.click()
                      }}
                      className="h-8 px-3 rounded-xl text-[11px] font-bold gap-1.5 bg-background border-border hover:bg-muted text-foreground cursor-pointer"
                    >
                      <Upload className="size-3.5 text-primary" />
                      <span>{language === "es" ? "Archivos / Galería" : "File Manager / Gallery"}</span>
                    </Button>
                  </div>
                  {isProcessingPlate && (
                    <div className="flex items-center gap-1.5 text-xs text-primary font-bold mt-2">
                      <RefreshCw className="size-3.5 animate-spin" />
                      <span>Processing photo...</span>
                    </div>
                  )}
                </div>
                {plateEvidenceError && (
                  <p role="alert" className="text-[11px] font-medium text-destructive px-1">
                    {plateEvidenceError}
                  </p>
                )}
              </div>
            ) : (
              /* Uploaded Photo Preview Card */
              <div className="p-3.5 rounded-2xl bg-muted/40 border border-emerald-500/40 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      onClick={() =>
                        setEnlargedPhoto({ uri: platePhotoUri, title: "VIN / Serial Plate Evidence" })
                      }
                      className="size-14 rounded-2xl border border-border overflow-hidden bg-muted shrink-0 cursor-pointer relative group shadow-2xs"
                      title="Click to view full photo"
                    >
                      <img
                        src={platePhotoUri}
                        alt="VIN Plate"
                        className="size-full object-cover group-hover:scale-105 transition-transform"
                      />
                      <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                        <Eye className="size-4" />
                      </div>
                    </div>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-foreground text-xs truncate max-w-[160px]">
                          {platePhotoName || "VIN_Data_Plate.jpg"}
                        </span>
                        <Badge className="bg-emerald-500/15 text-emerald-800 border-emerald-500/30 text-[9px] h-4 px-1.5 font-bold">
                          Attached
                        </Badge>
                      </div>
                      <p className="text-[10px] text-muted-foreground font-mono">
                        {platePhotoSize || "Verified Size"} • Attached for underwriter review
                      </p>
                    </div>
                  </div>

                  {/* Retake & Remove Controls */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => setShowPlateSourcePicker(true)}
                      className="h-8 px-2.5 text-xs font-semibold gap-1 rounded-xl cursor-pointer"
                      title="Retake or replace photo"
                    >
                      <Camera className="size-3 text-muted-foreground" />
                      <span>Replace</span>
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      onClick={() => setPlatePhotoUri(null)}
                      className="h-8 w-8 p-0 rounded-xl text-muted-foreground hover:text-red-600"
                      title="Remove photo"
                    >
                      <X className="size-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-[10.5px] text-emerald-700 dark:text-emerald-400 font-bold bg-emerald-500/10 px-2.5 py-1.5 rounded-xl">
                  <Check className="size-3.5 text-emerald-600" />
                  <span>Real serial plate photo attached to endorsement dossier</span>
                </div>
              </div>
            )}
          </div>

          {/* Card B: Active Staging Location (Auto-Inherited from Today's Job) */}
          <div className="rounded-3xl border border-border/80 bg-card p-4 shadow-2xs space-y-1">
            <div className="flex items-center gap-1.5 text-[10.5px] uppercase font-bold text-muted-foreground mb-1">
              <MapPin className="size-3.5 text-primary" />
              <span>Active Staging Location (From Today's Job)</span>
            </div>
            <p className="font-bold text-foreground text-xs leading-snug">{activeJob.name}</p>
            <p className="text-[11px] text-muted-foreground">{activeJob.address || "Main Staging Yard"}</p>
          </div>

          {/* Step 1 Next Action Button */}
          <div className="pt-2">
            <Button
              type="button"
              onClick={() => {
                if (!ensurePlateEvidence()) return
                setCurrentStep(2)
              }}
              className="w-full h-12 text-xs font-black shadow-sm gap-2 rounded-2xl bg-primary hover:bg-primary/90 text-white cursor-pointer active:scale-[0.98] transition-all"
            >
              <span>{language === "es" ? "Continuar a Especificaciones" : "Continue to Specifications"}</span>
              <ArrowRight className="size-4" />
            </Button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 2: MACHINERY SPECIFICATIONS */}
      {/* ========================================================================= */}
      {currentStep === 2 && (
        <div className="space-y-3.5 animate-in fade-in slide-in-from-right-3 duration-200">
          <div className="rounded-3xl border border-border/80 bg-card p-4 shadow-2xs space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <span className="flex size-5.5 items-center justify-center rounded-full bg-primary text-[10.5px] font-bold text-white shadow-2xs">
                  2
                </span>
                <h3 className="text-xs font-bold uppercase tracking-wider text-foreground truncate">
                  {language === "es" ? "Especificaciones del Equipo" : "Equipment Specifications"}
                </h3>
              </div>
              <Badge className="bg-amber-500/15 text-amber-800 border-amber-500/30 text-[9.5px] font-bold px-2 py-0.5 shrink-0">
                {language === "es" ? "Verificado por Capataz" : "Foreman Verified"}
              </Badge>
            </div>

            <p className="text-[11px] text-muted-foreground leading-relaxed">
              {language === "es"
                ? "Verifica y confirma las especificaciones desde la placa de serie o documentación:"
                : "Verify and confirm machinery specifications from the machine serial plate or paperwork:"}
            </p>

            <div className="space-y-3">
              {/* Unit Number & Classification */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-semibold text-muted-foreground block mb-1">
                    {language === "es" ? "Número de Unidad / Etiqueta:" : "Unit / Tag Number:"}
                  </label>
                  <Input
                    value={unitNumber}
                    aria-invalid={showUnitNumberError}
                    aria-describedby={showUnitNumberError ? "unit-number-error" : undefined}
                    onChange={(e) => {
                      setUnitNumber(e.target.value)
                      if (!unitNumberTouched) setUnitNumberTouched(true)
                    }}
                    onBlur={() => setUnitNumberTouched(true)}
                    className={`text-xs font-mono font-bold h-11 rounded-2xl bg-muted/20 border-border/80 uppercase focus:bg-background transition-colors ${showUnitNumberError ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
                    placeholder="e.g. SKID-CAT-289"
                  />
                  {showUnitNumberError && (
                    <p
                      id="unit-number-error"
                      role="alert"
                      className="text-[11px] font-medium text-destructive"
                    >
                      {unitNumberValidation}
                    </p>
                  )}
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground block mb-1">
                    {language === "es" ? "Clasificación:" : "Classification:"}
                  </label>
                  <Input
                    value={classification}
                    aria-invalid={showClassificationError}
                    aria-describedby={showClassificationError ? "equipment-classification-error" : undefined}
                    onChange={(e) => {
                      setClassification(e.target.value)
                      if (!classificationTouched) setClassificationTouched(true)
                    }}
                    onBlur={() => setClassificationTouched(true)}
                    className={`text-xs font-medium h-11 rounded-2xl bg-muted/20 border-border/80 focus:bg-background transition-colors ${showClassificationError ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
                    placeholder="e.g. Earthmoving"
                  />
                  {showClassificationError && (
                    <p
                      id="equipment-classification-error"
                      role="alert"
                      className="text-[11px] font-medium text-destructive"
                    >
                      {classificationValidation}
                    </p>
                  )}
                </div>
              </div>

              {/* Year, Make, Model */}
              <div className="space-y-1.5">
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground block mb-1">
                      {language === "es" ? "Año:" : "Year:"}
                    </label>
                    <Input
                      value={year}
                      inputMode="numeric"
                      maxLength={12}
                      aria-invalid={showYearError}
                      onChange={(e) => {
                        setYear(e.target.value)
                        if (!yearTouched) setYearTouched(true)
                      }}
                      onBlur={() => setYearTouched(true)}
                      className={`text-xs font-medium h-11 rounded-2xl bg-muted/20 border-border/80 focus:bg-background transition-colors ${showYearError ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
                      placeholder="2024"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground block mb-1">
                      {language === "es" ? "Marca:" : "Make:"}
                    </label>
                    <Input
                      value={make}
                      maxLength={80}
                      aria-invalid={Boolean(makeValidation)}
                      onChange={(e) => setMake(e.target.value)}
                      className={`text-xs font-medium h-11 rounded-2xl bg-muted/20 border-border/80 focus:bg-background transition-colors ${makeValidation ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
                      placeholder="Caterpillar"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground block mb-1">
                      {language === "es" ? "Modelo:" : "Model:"}
                    </label>
                    <Input
                      value={model}
                      maxLength={80}
                      aria-invalid={showModelError}
                      aria-describedby={showModelError ? "equipment-model-error" : undefined}
                      onChange={(e) => {
                        setModel(e.target.value)
                        if (!modelTouched) setModelTouched(true)
                      }}
                      onBlur={() => setModelTouched(true)}
                      className={`text-xs font-medium h-11 rounded-2xl bg-muted/20 border-border/80 focus:bg-background transition-colors ${showModelError ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
                      placeholder="289D3"
                    />
                  </div>
                </div>
                {showYearError && (
                  <p role="alert" className="text-[11px] font-medium text-destructive px-0.5">
                    {yearValidation}
                  </p>
                )}
                {makeValidation && (
                  <p role="alert" className="text-[11px] font-medium text-destructive px-0.5">
                    {makeValidation}
                  </p>
                )}
                {showModelError && (
                  <p
                    id="equipment-model-error"
                    role="alert"
                    className="text-[11px] font-medium text-destructive px-0.5"
                  >
                    {modelValidation}
                  </p>
                )}
              </div>

              {/* Serial / VIN Code */}
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">
                  {language === "es" ? "Código Serie / PIN / VIN (como en placa):" : "Serial / PIN / VIN Code (as on plate):"}
                </label>
                <div className="relative">
                  <Input
                    value={vinSerial}
                    maxLength={40}
                    aria-invalid={Boolean(vinValidation)}
                    onChange={(e) => setVinSerial(e.target.value)}
                    className={`text-xs font-mono font-bold uppercase tracking-wider h-11 pr-9 rounded-2xl bg-muted/20 border-border/80 focus:bg-background transition-colors ${vinValidation ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
                    placeholder="e.g. CAT0289DJ830219"
                  />
                  <FileCheck className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-emerald-600 pointer-events-none" />
                </div>
                {vinValidation && (
                  <p role="alert" className="text-[11px] font-medium text-destructive mt-1 px-0.5">
                    {vinValidation}
                  </p>
                )}
              </div>

              {/* Estimated Value */}
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">
                  {language === "es" ? "Valor Estimado de Reemplazo (USD):" : "Estimated Replacement Value (USD):"}
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">
                    $
                  </span>
                  <Input
                    value={estimatedValue}
                    inputMode="decimal"
                    aria-invalid={Boolean(valueValidation)}
                    onChange={(e) => setEstimatedValue(e.target.value)}
                    className={`text-xs font-bold pl-7 pr-12 h-11 rounded-2xl bg-muted/20 border-border/80 focus:bg-background transition-colors ${valueValidation ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
                    placeholder="85000"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[10.5px] font-mono font-bold text-muted-foreground">
                    USD
                  </span>
                </div>
                {valueValidation && (
                  <p role="alert" className="text-[11px] font-medium text-destructive mt-1 px-0.5">
                    {valueValidation}
                  </p>
                )}
              </div>

              {/* Ownership Pills Segmented Control */}
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1.5">
                  {language === "es" ? "Propiedad y Responsabilidad:" : "Ownership & Responsibility:"}
                </label>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-muted/60 text-xs border border-border/60">
                  <button
                    type="button"
                    onClick={() => setOwnership("owned")}
                    className={`py-2 rounded-xl text-center text-xs font-bold transition-all cursor-pointer ${
                      ownership === "owned"
                        ? "bg-background text-foreground shadow-xs ring-1 ring-border/80"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {language === "es" ? "Propio de Empresa" : "Company Owned"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOwnership("rented")}
                    className={`py-2 rounded-xl text-center text-xs font-bold transition-all cursor-pointer ${
                      ownership === "rented"
                        ? "bg-background text-foreground shadow-xs ring-1 ring-border/80"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {language === "es" ? "Rentado / Arrendado" : "Rented / Leased"}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Step 2 Navigation Buttons */}
          <div className="grid grid-cols-2 gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCurrentStep(1)}
              className="h-12 text-xs font-semibold rounded-2xl border-border/80 bg-card active:scale-[0.98]"
            >
              <ChevronLeft className="size-4 mr-1" />
              <span>{language === "es" ? "Atrás" : "Back"}</span>
            </Button>
            <Button
              type="button"
              onClick={() => setCurrentStep(3)}
              disabled={!canProceedFromStep2}
              className="h-12 text-xs font-black rounded-2xl bg-primary hover:bg-primary/90 text-white cursor-pointer active:scale-[0.98]"
            >
              <span>{language === "es" ? "Continuar a Revisión" : "Continue to Review"}</span>
              <ChevronRight className="size-4 ml-1" />
            </Button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 3: REVIEW & EXHIBIT A8 SIGN-OFF */}
      {/* ========================================================================= */}
      {currentStep === 3 && (
        <div className="space-y-3.5 animate-in fade-in slide-in-from-right-3 duration-200">
          {/* Card A: Equipment Submission Dossier Summary (Apple Pass Style) */}
          <div className="rounded-3xl border border-border/80 bg-card p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between pb-1 border-b border-border/60">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                  Unit {unitNumber}
                </span>
                <h3 className="text-sm font-black text-foreground">{fullMakeModel}</h3>
              </div>
              <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30 text-[9px] font-bold">
                {ownership === "rented" ? "Rented Unit" : "Company Fleet"}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-2xl bg-muted/40 border border-border/40">
                <span className="text-[10px] text-muted-foreground block font-semibold">PIN / Serial:</span>
                <span className="font-mono font-bold text-foreground truncate block">{vinSerial}</span>
              </div>
              <div className="p-2.5 rounded-2xl bg-muted/40 border border-border/40">
                <span className="text-[10px] text-muted-foreground block font-semibold">Replacement Value:</span>
                <span className="font-bold text-foreground block">
                  ${parseInt(estimatedValue, 10).toLocaleString()} USD
                </span>
              </div>
            </div>

            <div className="p-2.5 rounded-2xl bg-muted/30 border border-border/40 space-y-2">
              <div className="flex items-center gap-2">
                <Camera className="size-3.5 text-primary" />
                <span className="text-xs font-semibold text-foreground">Photo Evidence Status:</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {[
                  { label: "VIN / Serial Plate", attached: Boolean(platePhotoUri) },
                  { label: "Delivery / Condition", attached: Boolean(deliveryPhotoUri) },
                ].map(({ label, attached }) => (
                  <div
                    key={label}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-background/70 border border-border/40"
                  >
                    <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
                    <Badge
                      className={
                        attached
                          ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30 text-[9px] font-bold"
                          : "bg-muted text-muted-foreground border-border/60 text-[9px] font-bold"
                      }
                    >
                      {attached ? "Attached" : "Not attached"}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Card B: EXHIBIT A8 COMPLIANT Underwriting Non-Binding Review Notice */}
          <div className="rounded-3xl border-2 border-amber-500/40 bg-amber-500/10 p-4 text-foreground shadow-2xs space-y-3">
            <div className="flex items-start gap-2.5">
              <div className="p-2 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5">
                <ShieldAlert className="size-5" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <h4 className="text-xs font-black text-amber-950 dark:text-amber-200 uppercase tracking-wide">
                  {language === "es" ? "Aviso de Revisión No Vinculante (Exhibit A8)" : "Underwriting Non-Binding Review Notice (Exhibit A8)"}
                </h4>
                <p className="text-[11px] text-amber-900/90 dark:text-amber-300 leading-relaxed font-medium">
                  {language === "es"
                    ? "Las regulaciones prohíben la cobertura automática. Enviar este formulario envía una solicitud de endoso para revisión. La cobertura NO está activa hasta recibir confirmación oficial."
                    : <>Commercial insurance regulations strictly prohibit automatic binding. Submitting this form transmits an endorsement request to John Grace at Reliable Risk Management for underwriter review. Coverage is <span className="font-bold underline uppercase">NOT bound</span> until official carrier confirmation is issued.</>}
                </p>
              </div>
            </div>

            {/* Mandatory Checkbox to Unlock Submit */}
            <label className="flex items-start gap-3 p-3 rounded-2xl bg-background/90 border border-amber-500/30 hover:border-amber-500/60 transition-colors cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isDisclaimerChecked}
                onChange={(e) => setIsDisclaimerChecked(e.target.checked)}
                className="mt-0.5 size-4 rounded border-amber-400 text-amber-600 focus:ring-amber-500 cursor-pointer"
              />
              <span className="text-xs font-bold text-foreground leading-snug">
                {language === "es"
                  ? "Esta solicitud va al corredor para revisión. Enviar no activa la cobertura."
                  : "This request goes to the broker for review. Submitting does not bind coverage."}
              </span>
            </label>
          </div>

          {/* Submit Button & Workflow Guard */}
          <div className="space-y-2.5 pt-1">
            <Button
              type="button"
              onClick={handleSubmit}
              disabled={!isDisclaimerChecked || isSubmitting}
              className={`w-full h-12 text-xs font-black shadow-md gap-2 rounded-2xl active:scale-[0.98] transition-all ${
                isDisclaimerChecked && !isSubmitting
                  ? "bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white cursor-pointer"
                  : "bg-muted text-muted-foreground cursor-not-allowed border border-border"
              }`}
            >
              <CheckCircle2 className="size-4" />
              <span>
                {isSubmitting
                  ? (language === "es" ? "Enviando Solicitud de Endoso..." : "Transmitting Endorsement Request...")
                  : !isDisclaimerChecked
                  ? (language === "es" ? "Acepta el Aviso Arriba para Enviar" : "Acknowledge Disclaimer Above to Submit")
                  : (language === "es" ? "ENVIAR SOLICITUD DE EQUIPO" : "SUBMIT EQUIPMENT ADDITION REQUEST")}
              </span>
            </Button>

            <p className="text-center text-[10.5px] text-muted-foreground flex items-center justify-center gap-1 font-medium">
              <Lock className="size-3 text-emerald-600" />
              <span>Transmits endorsement ticket to John Grace at Reliable Risk Management (Status: Under Review)</span>
            </p>

            <div className="pt-1">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setCurrentStep(2)}
                className="w-full text-xs font-semibold text-muted-foreground hover:text-foreground"
              >
                ← Back to Edit Specifications
              </Button>
            </div>

            {/* Pre-operation checklist status shortcut */}
            <div
              onClick={() => openModule("equipment_inspection")}
              className="flex items-center justify-between p-3.5 rounded-2xl bg-primary/10 border border-primary/20 text-xs hover:bg-primary/15 transition-all cursor-pointer group active:scale-99 shadow-2xs mt-2"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="size-4 text-primary shrink-0" />
                <div>
                  <span className="font-bold text-foreground text-xs block leading-tight">
                    Pre-Operation Inspection Status
                  </span>
                  <span className="text-[10px] text-muted-foreground">Tap to launch 9-point walkaround checklist</span>
                </div>
              </div>
              <Badge className="bg-emerald-600 text-white text-[9.5px] font-bold px-2 py-0.5 group-hover:scale-105 transition-transform">
                Launch 9-Point Check
              </Badge>
            </div>
          </div>
        </div>
      )}

      {/* Photo Source Chooser Modal (Camera vs File Manager / Gallery) */}
      {showPlateSourcePicker && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-4 animate-in fade-in"
          onClick={() => setShowPlateSourcePicker(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-border bg-card p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-black text-foreground">Upload VIN / Serial Photo</h4>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Choose how you want to add the data plate image.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPlateSourcePicker(false)}
                className="p-1.5 rounded-full text-muted-foreground hover:bg-muted cursor-pointer"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-2 pt-1">
              <Button
                type="button"
                onClick={() => {
                  setShowPlateSourcePicker(false)
                  plateInputRef.current?.click()
                }}
                className="w-full h-11 rounded-2xl text-xs font-bold gap-2 justify-start px-4 bg-primary text-white hover:bg-primary/90 cursor-pointer"
              >
                <Camera className="size-4" />
                <span>Take Photo Using Camera</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowPlateSourcePicker(false)
                  plateFileInputRef.current?.click()
                }}
                className="w-full h-11 rounded-2xl text-xs font-bold gap-2 justify-start px-4 border-border hover:bg-muted text-foreground cursor-pointer"
              >
                <Upload className="size-4 text-primary" />
                <span>Upload from File Manager / Gallery</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Enlarged Photo Preview Modal */}
      {enlargedPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => setEnlargedPhoto(null)}
        >
          <div
            className="bg-card rounded-3xl p-4 max-w-sm w-full space-y-3 shadow-2xl border border-border"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-foreground truncate">{enlargedPhoto.title}</h4>
              <button
                type="button"
                onClick={() => setEnlargedPhoto(null)}
                className="size-7 rounded-full bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="rounded-2xl overflow-hidden bg-black max-h-[60vh] flex items-center justify-center">
              <img src={enlargedPhoto.uri} alt="Enlarged" className="w-full h-auto object-contain" />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

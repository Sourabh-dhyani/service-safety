import * as React from "react"
import { useSearchParams } from "react-router-dom"
import { useApp } from "@/context/AppContext"
import { submissionsService } from "@/services/submissionsService"
import { validatePersonName } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { VoiceAudioPlayer } from "@/components/common/VoiceAudioPlayer"
import {
  ArrowLeft,
  Car,
  UserX,
  Building,
  Wrench,
  Camera,
  Mic,
  Send,
  ShieldAlert,
  CheckSquare,
  Square,
  Gavel,
  Shield,
  Plus,
  Clock,
  MapPin,
  Calendar,
  AlertTriangle,
  FileText,
  User,
  Phone,
  FileCheck2,
  Trash2,
  Loader2,
  Eye,
} from "lucide-react"

interface EvidencePhoto {
  id: string
  name: string
  uri: string
  size?: string
}

/** Resize and compress a selected image file to a JPEG data URI fallback. */
function processImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string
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
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height)
          resolve(canvas.toDataURL("image/jpeg", 0.85))
        } else {
          resolve(dataUrl)
        }
      }
      img.onerror = () => resolve(dataUrl)
      img.src = dataUrl
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

export function ClaimAlertModule() {
  const {
    closeModule,
    activeJob,
    role,
    brokerEmail,
    bossEmail,
    openVoiceModal,
    addSubmission,
    showToast,
    language,
  } = useApp()

  const [searchParams] = useSearchParams()
  const typeParam = searchParams.get("type")
  const initialClaimType: "auto" | "wc" | "gl" | "equipment" =
    typeParam === "auto" || typeParam === "gl" || typeParam === "equipment" || typeParam === "wc"
      ? typeParam
      : "wc"

  const [claimType, setClaimType] = React.useState<"auto" | "wc" | "gl" | "equipment">(initialClaimType)

  // Common Incident Metadata
  const [incidentDate, setIncidentDate] = React.useState(new Date().toISOString().split("T")[0])
  const [incidentTime, setIncidentTime] = React.useState(() => {
    const now = new Date()
    return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
  })
  const [incidentTimeTouched, setIncidentTimeTouched] = React.useState(false)
  const [incidentLocation, setIncidentLocation] = React.useState(
    activeJob ? `${activeJob.name} - Work Zone / Gate 2` : "Main Work Zone"
  )
  const [description, setDescription] = React.useState("")
  const [descriptionAudioUri, setDescriptionAudioUri] = React.useState("")
  const [descriptionAudioDuration, setDescriptionAudioDuration] = React.useState<number | undefined>(undefined)

  // Category-Specific Dynamic State
  const formatClinicSummary = (uc?: { name?: string; address?: string }) =>
    [uc?.name, uc?.address].filter(Boolean).join(" — ")

  // 1. Workers' Comp fields
  const [injuredWorker, setInjuredWorker] = React.useState("")
  const [bodyPart, setBodyPart] = React.useState("Right Ankle / Foot")
  const [treatmentFacility, setTreatmentFacility] = React.useState(
    formatClinicSummary(activeJob.urgentCare)
  )
  const [facilityPhone, setFacilityPhone] = React.useState(
    activeJob.urgentCare?.phone || ""
  )

  // 2. Auto Collision fields
  const [companyDriver, setCompanyDriver] = React.useState("")
  const [companyVehicleUnit, setCompanyVehicleUnit] = React.useState("Truck Unit #F-550 (Tag 7XY892)")
  const [policeReportNumber, setPoliceReportNumber] = React.useState("LAPD-26-881920")
  const [otherDriverName, setOtherDriverName] = React.useState("Mark Johnson")
  const [otherDriverPhone, setOtherDriverPhone] = React.useState("(213) 555-9011")
  const [otherDriverInsurance, setOtherDriverInsurance] = React.useState("Travelers Policy #TRV-89104")

  // 3. General Liability fields
  const [damagedProperty, setDamagedProperty] = React.useState("Visitor Parking Perimeter Fence & Vehicle")
  const [affectedPartyName, setAffectedPartyName] = React.useState("Property Owner / GC Site Super")
  const [affectedPartyPhone, setAffectedPartyPhone] = React.useState("(213) 555-7721")

  // 4. Equipment Loss fields
  const [machineryName, setMachineryName] = React.useState("Telehandler 10K Reach Forklift")
  const [equipmentSerial, setEquipmentSerial] = React.useState("CAT-TH-9842 (Rented)")
  const [rentalVendor, setRentalVendor] = React.useState("United Rentals Yard Service (800-555-8736)")

  // Evidence Photos State
  const [photos, setPhotos] = React.useState<EvidencePhoto[]>([])
  const [isUploadingPhoto, setIsUploadingPhoto] = React.useState(false)
  const [previewPhoto, setPreviewPhoto] = React.useState<EvidencePhoto | null>(null)
  const fileInputRef = React.useRef<HTMLInputElement>(null)

  // Mandatory Affirmations
  const [isEMSConfirmed, setIsEMSConfirmed] = React.useState(true)
  const [isGCNotified, setIsGCNotified] = React.useState(true)
  const [isDisclaimerAcknowledged, setIsDisclaimerAcknowledged] = React.useState(false)
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [sendResult, setSendResult] = React.useState<{
    status: "synced" | "pending" | "failed"
    message: string
  } | null>(null)
  const [submitAttempted, setSubmitAttempted] = React.useState(false)
  const [touchedFields, setTouchedFields] = React.useState<Record<string, boolean>>({})

  const markFieldTouched = (field: string) => {
    setTouchedFields((prev) => (prev[field] ? prev : { ...prev, [field]: true }))
  }

  // Handle Category Switching and clean state transitions
  const handleCategoryChange = (type: "auto" | "wc" | "gl" | "equipment") => {
    setClaimType(type)
    setSubmitAttempted(false)
    if (type === "wc") {
      setDescription(
        "Employee sustained acute ankle sprain while descending formwork access ladder. First aid evaluated on site; routed to authorized occupational health center."
      )
    } else if (type === "auto") {
      setDescription(
        "While backing into unloading stall at project entrance, Company truck grazed delivery flatbed trailer. No injuries reported; photographs and insurance exchange documented."
      )
    } else if (type === "gl") {
      setDescription(
        "Concrete splatter reached perimeter protection and parked vehicle during pump wash-out. Photographed surface; owner contact gathered."
      )
    } else if (type === "equipment") {
      setDescription(
        "Rented telehandler hydraulic hose fitting failed in staging yard. Fluid containment kit deployed immediately; machine locked out and tagged out of service."
      )
    }
  }

  // Pre-seed default description on initial load and sync activeJob changes
  React.useEffect(() => {
    handleCategoryChange(initialClaimType)
  }, [initialClaimType])

  React.useEffect(() => {
    setIncidentLocation(activeJob ? `${activeJob.name} - Work Zone / Gate 2` : "Main Work Zone")
    setTreatmentFacility(formatClinicSummary(activeJob.urgentCare))
    setFacilityPhone(activeJob.urgentCare?.phone || "")
  }, [activeJob?.id, activeJob?.urgentCare?.name, activeJob?.urgentCare?.address, activeJob?.urgentCare?.phone])

  const handleVoiceDescription = () => {
    openVoiceModal("Claim Incident Summary", (transcript, audioUri, duration) => {
      if (audioUri) {
        setDescriptionAudioUri(audioUri)
        setDescriptionAudioDuration(duration)
        if (!description.trim()) {
          setDescription(language === "es" ? "[Nota de voz adjunta]" : "[Voice Note Attached]")
        }
        showToast(
          language === "es" ? "Nota de voz adjunta" : "Voice Note Attached",
          language === "es" ? "Audio del incidente adjunto al reclamo." : "Incident voice recording attached.",
          "success"
        )
      } else if (transcript) {
        setDescription((prev) => (prev ? `${prev} ${transcript}` : transcript))
      }
    })
  }

  const handleAddPhoto = () => {
    fileInputRef.current?.click()
  }

  const handlePhotoFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || [])
    e.target.value = ""
    if (selectedFiles.length === 0) return

    const imageFiles = selectedFiles.filter((file) => file.type.startsWith("image/"))
    if (imageFiles.length === 0) {
      showToast("Invalid File", "Please select an image file (JPG, PNG, WebP, HEIC).", "warning")
      return
    }

    setIsUploadingPhoto(true)
    try {
      const uploadedPhotos: EvidencePhoto[] = []

      for (const file of imageFiles) {
        const compressedDataUri = await processImageFile(file)
        let finalUri = compressedDataUri

        try {
          const storageUrl = await submissionsService.uploadPhoto(file, "claims")
          if (storageUrl) {
            finalUri = storageUrl
          }
        } catch (uploadErr) {
          console.warn("[ClaimAlertModule] Supabase upload fallback to local data URI:", uploadErr)
        }

        uploadedPhotos.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: file.name,
          uri: finalUri,
          size: `${(file.size / 1024).toFixed(1)} KB`,
        })
      }

      setPhotos((prev) => [...prev, ...uploadedPhotos])
      showToast(
        "Photo Uploaded",
        uploadedPhotos.length === 1
          ? `${uploadedPhotos[0].name} attached to claim evidence`
          : `${uploadedPhotos.length} evidence photos attached to claim packet`,
        "success"
      )
    } catch (err) {
      console.error("[ClaimAlertModule] Photo processing failed:", err)
      showToast("Upload Error", "Failed to process selected image file.", "error")
    } finally {
      setIsUploadingPhoto(false)
    }
  }

  const handleRemovePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index))
    showToast("Photo Removed", "Evidence photo removed from claim packet", "info")
  }

  const incidentTimeValidation = React.useMemo(() => {
    const trimmed = incidentTime.trim()
    if (!trimmed) {
      return "Please select or enter a valid incident time (HH:MM)."
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(trimmed)) {
      return "Time must be in valid HH:MM format (e.g., 14:30)."
    }
    return null
  }, [incidentTime])
  const showIncidentTimeError =
    Boolean(incidentTimeValidation) &&
    (submitAttempted || incidentTimeTouched || incidentTime.trim().length > 0)

  const mandatoryValidationErrors = React.useMemo(() => {
    const errors: Record<string, string> = {}
    if (!incidentDate.trim()) {
      errors.incidentDate = "Incident date is required."
    }
    if (!incidentLocation.trim()) {
      errors.incidentLocation = "Specific jobsite location is required."
    }
    if (!description.trim() || description.trim().length < 15) {
      errors.description = "Please provide a factual incident summary (at least 15 characters)."
    }

    if (claimType === "wc") {
      if (!injuredWorker.trim()) {
        errors.injuredWorker = "Injured worker / employee name is required."
      } else {
        const nameErr = validatePersonName(injuredWorker, "Injured worker / employee name")
        if (nameErr) errors.injuredWorker = nameErr
      }
      if (!bodyPart.trim()) {
        errors.bodyPart = "Body part / nature of injury is required."
      }
      if (!treatmentFacility.trim()) {
        errors.treatmentFacility = "Authorized occupational clinic or hospital is required."
      }
    } else if (claimType === "auto") {
      if (!companyDriver.trim()) {
        errors.companyDriver = "Company driver name is required."
      } else {
        const driverErr = validatePersonName(companyDriver, "Company driver name")
        if (driverErr) errors.companyDriver = driverErr
      }
      if (!companyVehicleUnit.trim()) {
        errors.companyVehicleUnit = "Company vehicle unit # is required."
      }
      const otherDriverErr = validatePersonName(otherDriverName, "Other driver full name")
      if (otherDriverErr) errors.otherDriverName = otherDriverErr
    } else if (claimType === "gl") {
      if (!damagedProperty.trim()) {
        errors.damagedProperty = "Damaged property / structure description is required."
      }
    } else if (claimType === "equipment") {
      if (!machineryName.trim()) {
        errors.machineryName = "Machinery / equipment name is required."
      }
    }

    return errors
  }, [
    claimType,
    incidentDate,
    incidentLocation,
    description,
    injuredWorker,
    bodyPart,
    treatmentFacility,
    companyDriver,
    companyVehicleUnit,
    otherDriverName,
    damagedProperty,
    machineryName,
  ])

  const getVisibleFieldError = (field: string) =>
    submitAttempted || touchedFields[field] ? mandatoryValidationErrors[field] : undefined

  const handleSubmitClaim = async () => {
    setSubmitAttempted(true)

    if (mandatoryValidationErrors.incidentDate) {
      showToast("Date Required", mandatoryValidationErrors.incidentDate, "warning")
      return
    }

    if (incidentTimeValidation) {
      setIncidentTimeTouched(true)
      showToast("Invalid Time", incidentTimeValidation, "warning")
      return
    }

    if (mandatoryValidationErrors.incidentLocation) {
      showToast("Location Required", mandatoryValidationErrors.incidentLocation, "warning")
      return
    }

    if (mandatoryValidationErrors.description) {
      showToast("Required Description", mandatoryValidationErrors.description, "warning")
      return
    }

    const categorySpecificOrder: Record<typeof claimType, string[]> = {
      wc: ["injuredWorker", "bodyPart", "treatmentFacility"],
      auto: ["companyDriver", "companyVehicleUnit", "otherDriverName"],
      gl: ["damagedProperty"],
      equipment: ["machineryName"],
    }
    const firstMissingCategoryField = categorySpecificOrder[claimType].find(
      (field) => Boolean(mandatoryValidationErrors[field])
    )
    if (firstMissingCategoryField) {
      showToast(
        "Required Field Missing",
        mandatoryValidationErrors[firstMissingCategoryField],
        "warning"
      )
      return
    }

    const requiresLegalAffirmations = claimType !== "wc"
    if ((requiresLegalAffirmations && (!isEMSConfirmed || !isGCNotified)) || !isDisclaimerAcknowledged) {
      showToast(
        "Required Affirmations",
        requiresLegalAffirmations
          ? "Please acknowledge all safety certifications and the broker disclaimer."
          : "Please acknowledge the broker disclaimer.",
        "warning"
      )
      return
    }

    const approvedRecipients = Array.from(
      new Set(
        [brokerEmail, bossEmail]
          .map((e) => e?.trim())
          .filter((e): e is string => Boolean(e && e.includes("@")))
      )
    )
    if (approvedRecipients.length === 0) {
      showToast(
        "Missing Recipients",
        "Please configure an insurance broker or designated company contact email before submitting.",
        "error"
      )
      return
    }

    setIsSubmitting(true)

    // Build category-specific data payload
    let categoryData: Record<string, any> = {}
    if (claimType === "wc") {
      categoryData = {
        injuredWorker: injuredWorker.trim(),
        bodyPart: bodyPart.trim(),
        clinic: treatmentFacility.trim(),
        clinicPhone: facilityPhone.trim(),
      }
    } else if (claimType === "auto") {
      categoryData = {
        companyDriver: companyDriver.trim(),
        companyVehicle: companyVehicleUnit.trim(),
        policeReportNumber: policeReportNumber.trim(),
        otherDriver: {
          name: otherDriverName,
          phone: otherDriverPhone,
          insurance: otherDriverInsurance,
        },
      }
    } else if (claimType === "gl") {
      categoryData = {
        damagedProperty: damagedProperty.trim(),
        affectedParty: {
          name: affectedPartyName,
          phone: affectedPartyPhone,
        },
      }
    } else {
      categoryData = {
        machineryName: machineryName.trim(),
        equipmentSerial: equipmentSerial.trim(),
        rentalVendor: rentalVendor.trim(),
      }
    }

    try {
      setSendResult(null)
      const submitted = await addSubmission({
        moduleType: "claim_alert",
        title: `Notify Broker of a Possible Claim: ${claimType.toUpperCase()} - ${activeJob.name}`,
        data: {
          claimType,
          incidentDate,
          incidentTime,
          location: incidentLocation,
          description: description.trim(),
          ...categoryData,
          photos: photos.map((p) => p.uri),
          photosCount: photos.length,
          photosList: photos.map((p) => p.name),
          mandatoryAffirmations: {
            ...(claimType !== "wc"
              ? {
                  emsOffered: isEMSConfirmed,
                  gcNotified: isGCNotified,
                  gcContactName: activeJob.gcContact || activeJob.superintendent || "GC Superintendent",
                }
              : {}),
            brokerDisclaimerAccepted: isDisclaimerAcknowledged,
          },
          dispatchedRecipients: approvedRecipients,
        },
        recipients: approvedRecipients,
      })

      if (role === "superintendent" && !submitted.emailDispatched) {
        const message =
          submitted.syncStatus === "pending"
            ? "Saved offline. Notify the office directly for urgent incidents."
            : "Report saved. Email delivery is unconfirmed. Contact the office."
        setSendResult({ status: submitted.syncStatus === "pending" ? "pending" : "failed", message })
        showToast("Delivery unconfirmed", message, "warning")
      } else if (submitted.syncStatus === "synced") {
        const msg = "Your incident details were sent to John Grace, your insurance broker."
        setSendResult({ status: "synced", message: msg })
        showToast("Sent to Broker", msg, "success")
      } else if (submitted.syncStatus === "pending") {
        const msg =
          "Queued offline: your incident notification is saved locally and has not been sent to John Grace yet. It will send when you are back online."
        setSendResult({ status: "pending", message: msg })
        showToast("Queued Offline", msg, "warning")
      } else {
        const msg = "Failed to send your incident details to John Grace. Please try again."
        setSendResult({ status: "failed", message: msg })
        showToast("Send Failed", msg, "error")
      }
    } catch (err: any) {
      console.error("[ClaimAlertModule] Submission error:", err)
      const msg = err?.message || "Failed to send your incident details to John Grace. Please try again."
      setSendResult({ status: "failed", message: msg })
      showToast("Send Failed", msg, "error")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="px-4 py-4 space-y-4 animate-in fade-in duration-200 w-full max-w-full overflow-hidden pb-20">
      {/* Top Header Navigation Bar */}
      <div className="flex items-center justify-between pb-0.5">
        <button
          type="button"
          onClick={closeModule}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-muted-foreground hover:text-foreground transition-colors cursor-pointer bg-muted/60 hover:bg-muted px-3.5 py-1.5 rounded-full border border-border/60"
        >
          <ArrowLeft className="size-3.5" />
          <span>{language === "es" ? "Volver" : "Back"}</span>
        </button>
        <span className="text-[11px] font-mono text-muted-foreground tracking-wider uppercase font-semibold">
          MOD-CLM-01
        </span>
      </div>

      {/* Screen Title Banner with Active Job Context */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-rose-500/15 via-rose-500/5 to-card p-4 text-foreground shadow-2xs border border-rose-500/30 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            <div className="p-2 rounded-2xl bg-rose-500/15 text-rose-700 dark:text-rose-400 shrink-0">
              <ShieldAlert className="size-4.5" />
            </div>
            <Badge className="bg-rose-600 text-white text-[9.5px] font-bold px-2.5 py-0.5 shadow-2xs whitespace-nowrap shrink-0">
              {language === "es" ? "Aviso Inmediato (FNOL)" : "Immediate Notice (FNOL)"}
            </Badge>
          </div>
          <span className="text-[10.5px] font-mono text-muted-foreground font-semibold shrink-0">
            {language === "es" ? "Obra" : "Job"} #{activeJob.jobNumber || "SITE"}
          </span>
        </div>

        <div className="space-y-1">
          <h2 className="text-sm sm:text-base font-black text-foreground tracking-tight leading-snug">
            {language === "es" ? "Notificar al Corredor de un Posible Reclamo" : "Notify Broker of a Possible Claim"}
          </h2>
          <p className="text-xs text-muted-foreground font-medium leading-relaxed">
            {language === "es"
              ? "Reporte inmediato de incidentes y envío de evidencia a Gerencia y Administración de Reclamos."
              : "Immediate incident reporting & evidence broadcast to Management and Admin Claims Triage."}
          </p>
        </div>

        {/* Inherited Jobsite Context Pill (Select Today's Job Once) */}
        <div className="p-2.5 rounded-xl bg-background/80 border border-rose-500/20 text-xs flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between text-muted-foreground">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground min-w-0">
            <Building className="size-3.5 text-rose-600 shrink-0" />
            <span className="leading-snug">{activeJob.name}</span>
          </span>
          <span className="text-[10px] font-mono text-muted-foreground sm:text-right shrink-0 pl-5 sm:pl-0">
            GC: {activeJob.gcCompany || "General Contractor"}
          </span>
        </div>
      </div>

      {/* 1. Category Selector */}
      <div className="rounded-2xl border border-border/80 bg-card p-3.5 sm:p-4 shadow-xs space-y-3">
        <div className="flex items-center gap-2">
          <span className="flex size-5.5 items-center justify-center rounded-full bg-primary text-[10.5px] font-bold text-white shadow-2xs">
            1
          </span>
          <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
            {language === "es" ? "Categoría de Incidente y Reclamo" : "Incident & Claim Category"}
          </h3>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleCategoryChange("wc")}
            className={`p-3 rounded-2xl border text-xs font-bold flex flex-col items-center justify-center gap-1.5 transition-all shadow-2xs cursor-pointer ${
              claimType === "wc"
                ? "border-primary bg-primary/10 text-primary shadow-xs ring-2 ring-primary/25"
                : "border-border/80 bg-background text-muted-foreground hover:bg-muted/40 hover:text-foreground"
            }`}
          >
            <UserX className="size-5 shrink-0" />
            <span className="text-xs font-bold">{language === "es" ? "Compensación Laboral" : "Workers' Comp"}</span>
          </button>

          <button
            type="button"
            onClick={() => handleCategoryChange("auto")}
            className={`p-3 rounded-2xl border text-xs font-bold flex flex-col items-center justify-center gap-1.5 transition-all shadow-2xs cursor-pointer ${
              claimType === "auto"
                ? "border-primary bg-primary/10 text-primary shadow-xs ring-2 ring-primary/25"
                : "border-border/80 bg-background text-muted-foreground hover:bg-muted/40 hover:text-foreground"
            }`}
          >
            <Car className="size-5 shrink-0" />
            <span className="text-xs font-bold">{language === "es" ? "Colisión Vehicular" : "Auto Collision"}</span>
          </button>

          <button
            type="button"
            onClick={() => handleCategoryChange("gl")}
            className={`p-3 rounded-2xl border text-xs font-bold flex flex-col items-center justify-center gap-1.5 transition-all shadow-2xs cursor-pointer ${
              claimType === "gl"
                ? "border-primary bg-primary/10 text-primary shadow-xs ring-2 ring-primary/25"
                : "border-border/80 bg-background text-muted-foreground hover:bg-muted/40 hover:text-foreground"
            }`}
          >
            <Building className="size-5 shrink-0" />
            <span className="text-xs font-bold">{language === "es" ? "Responsabilidad General" : "General Liability"}</span>
          </button>

          <button
            type="button"
            onClick={() => handleCategoryChange("equipment")}
            className={`p-3 rounded-2xl border text-xs font-bold flex flex-col items-center justify-center gap-1.5 transition-all shadow-2xs cursor-pointer ${
              claimType === "equipment"
                ? "border-primary bg-primary/10 text-primary shadow-xs ring-2 ring-primary/25"
                : "border-border/80 bg-background text-muted-foreground hover:bg-muted/40 hover:text-foreground"
            }`}
          >
            <Wrench className="size-5 shrink-0" />
            <span className="text-xs font-bold">{language === "es" ? "Pérdida de Equipo" : "Equipment Loss"}</span>
          </button>
        </div>
      </div>

      {/* Claim-Type Specific Guidance Banner */}
      {claimType === "auto" && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-950 dark:text-amber-200 space-y-1">
          <div className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-300">
            <ShieldAlert className="size-4 shrink-0 text-amber-600" />
            <span>Auto Accident Legal Rule: Do Not Admit Fault</span>
          </div>
          <p className="text-[11px] leading-relaxed text-amber-900 dark:text-amber-200">
            <strong>Do not admit fault</strong> or negotiate liability at the scene. Photograph all vehicle tags, driver licenses, and exchange insurance cards.
          </p>
        </div>
      )}

      {claimType === "gl" && (
        <div className="rounded-2xl border border-purple-500/30 bg-purple-500/10 p-3.5 text-xs text-purple-950 dark:text-purple-200 space-y-1">
          <div className="flex items-center gap-2 font-bold text-purple-900 dark:text-purple-300">
            <ShieldAlert className="size-4 shrink-0 text-purple-600" />
            <span>General Liability Third-Party Protocol</span>
          </div>
          <p className="text-[11px] leading-relaxed text-purple-900 dark:text-purple-200">
            Isolate damaged area immediately. Photograph physical boundaries and avoid making oral settlement promises to the property owner or GC.
          </p>
        </div>
      )}

      {claimType === "equipment" && (
        <div className="rounded-2xl border border-orange-500/30 bg-orange-500/10 p-3.5 text-xs text-orange-950 dark:text-orange-200 space-y-1">
          <div className="flex items-center gap-2 font-bold text-orange-900 dark:text-orange-300">
            <ShieldAlert className="size-4 shrink-0 text-orange-600" />
            <span>Equipment Lock-Out / Tag-Out Standard</span>
          </div>
          <p className="text-[11px] leading-relaxed text-orange-900 dark:text-orange-200">
            Tag out equipment immediately to prevent further damage. Preserve hour meter reading, fluid spills, and rental agreement inspection records.
          </p>
        </div>
      )}

      {/* 2. Incident Description & Location Card */}
      <div className="rounded-2xl border border-border/80 bg-card p-3.5 sm:p-4 shadow-xs space-y-3.5">
        <div className="flex items-center gap-2">
          <span className="flex size-5.5 items-center justify-center rounded-full bg-primary text-[10.5px] font-bold text-white shadow-2xs">
            2
          </span>
          <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
            {language === "es" ? "Descripción y Ubicación del Incidente" : "Incident Description & Location"}
          </h3>
        </div>

        <div className="space-y-1.5">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1.5 flex items-center gap-1">
                <Calendar className="size-3 text-muted-foreground" />
                <span>{language === "es" ? "Fecha *:" : "Date *:"}</span>
              </label>
              <Input
                type="date"
                value={incidentDate}
                aria-invalid={Boolean(getVisibleFieldError("incidentDate"))}
                aria-describedby={getVisibleFieldError("incidentDate") ? "incident-date-error" : undefined}
                onChange={(e) => {
                  setIncidentDate(e.target.value)
                  markFieldTouched("incidentDate")
                }}
                onBlur={() => markFieldTouched("incidentDate")}
                className={`text-xs h-10 rounded-xl border-border/80 ${getVisibleFieldError("incidentDate") ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
              />
              {getVisibleFieldError("incidentDate") && (
                <p id="incident-date-error" role="alert" className="text-[11px] font-medium text-destructive px-0.5">
                  {getVisibleFieldError("incidentDate")}
                </p>
              )}
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1.5 flex items-center gap-1">
                <Clock className="size-3 text-muted-foreground" />
                <span>{language === "es" ? "Hora *:" : "Time *:"}</span>
              </label>
              <Input
                type="time"
                value={incidentTime}
                aria-invalid={showIncidentTimeError}
                aria-describedby={showIncidentTimeError ? "incident-time-error" : undefined}
                onChange={(e) => {
                  setIncidentTime(e.target.value)
                  if (!incidentTimeTouched) setIncidentTimeTouched(true)
                }}
                onBlur={() => setIncidentTimeTouched(true)}
                className={`text-xs h-10 rounded-xl border-border/80 ${showIncidentTimeError ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
              />
              {showIncidentTimeError && (
                <p id="incident-time-error" role="alert" className="text-[11px] font-medium text-destructive px-0.5">
                  {incidentTimeValidation}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-muted-foreground block mb-1.5 flex items-center gap-1">
            <MapPin className="size-3 text-muted-foreground" />
            <span>{language === "es" ? "Área / Ubicación Específica en Obra *" : "Specific Jobsite Location / Area *"}</span>
          </label>
          <Input
            value={incidentLocation}
            maxLength={120}
            aria-invalid={Boolean(getVisibleFieldError("incidentLocation"))}
            onChange={(e) => {
              setIncidentLocation(e.target.value)
              markFieldTouched("incidentLocation")
            }}
            onBlur={() => markFieldTouched("incidentLocation")}
            placeholder="e.g. South Gate entrance, 3rd floor deck"
            className={`text-xs h-10 rounded-xl border-border/80 ${getVisibleFieldError("incidentLocation") ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
          />
          {getVisibleFieldError("incidentLocation") && (
            <p role="alert" className="text-[11px] font-medium text-destructive px-0.5">
              {getVisibleFieldError("incidentLocation")}
            </p>
          )}
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-muted-foreground">
              {language === "es" ? "Resumen del Incidente y Narrativa *" : "Incident Summary & Factual Narrative *"}
            </label>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-muted-foreground font-mono">
                {description.length}/800
              </span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={handleVoiceDescription}
                className="h-6 text-[10.5px] font-bold text-primary hover:bg-primary/10 gap-1 rounded-lg px-2"
              >
                <Mic className="size-3" />
                <span>{language === "es" ? "Dictar por Voz" : "Voice Dictate"}</span>
              </Button>
            </div>
          </div>
          <Textarea
            value={description}
            maxLength={800}
            aria-invalid={Boolean(getVisibleFieldError("description"))}
            onChange={(e) => {
              setDescription(e.target.value)
              markFieldTouched("description")
            }}
            onBlur={() => markFieldTouched("description")}
            placeholder="Describe what occurred, who was present, and what emergency containment actions were taken..."
            className={`text-xs font-medium rounded-xl border-border/80 min-h-[76px] resize-none leading-relaxed ${getVisibleFieldError("description") ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
            rows={3}
          />
          {getVisibleFieldError("description") && (
            <p role="alert" className="text-[11px] font-medium text-destructive px-0.5">
              {getVisibleFieldError("description")}
            </p>
          )}
          {descriptionAudioUri && (
            <div className="pt-1.5">
              <VoiceAudioPlayer
                audioUri={descriptionAudioUri}
                duration={descriptionAudioDuration}
                label={language === "es" ? "Nota de Voz del Incidente" : "Incident Voice Note"}
                onRemove={() => {
                  setDescriptionAudioUri("")
                  setDescriptionAudioDuration(undefined)
                }}
              />
            </div>
          )}
        </div>

        {/* Evidence Photos Row */}
        <div className="space-y-2.5 pt-2 border-t border-border/60">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={handlePhotoFilesSelected}
          />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <Camera className="size-4 text-primary" />
              <span>Evidence Photos ({photos.length} Captured)</span>
            </div>
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={isUploadingPhoto}
              onClick={handleAddPhoto}
              className="text-xs font-bold h-7.5 px-2.5 rounded-xl gap-1 border-border bg-background hover:bg-muted cursor-pointer"
            >
              {isUploadingPhoto ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  <span>Uploading...</span>
                </>
              ) : (
                <>
                  <Plus className="size-3.5" />
                  <span>Add Photo</span>
                </>
              )}
            </Button>
          </div>

          {photos.length === 0 ? (
            <button
              type="button"
              onClick={handleAddPhoto}
              disabled={isUploadingPhoto}
              className="w-full p-4 rounded-xl border border-dashed border-border/80 bg-muted/20 hover:bg-muted/40 transition-colors text-center space-y-1 cursor-pointer"
            >
              <Camera className="size-5 mx-auto text-muted-foreground" />
              <p className="text-[11px] font-semibold text-foreground">
                No evidence photos attached yet
              </p>
              <p className="text-[10px] text-muted-foreground">
                Tap Add Photo to select or capture incident images from your device
              </p>
            </button>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {photos.map((item, idx) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between p-2 rounded-xl bg-muted/40 border border-border/60 text-xs gap-2.5"
                >
                  <button
                    type="button"
                    onClick={() => setPreviewPhoto(item)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left group cursor-pointer"
                  >
                    <div className="relative size-12 rounded-lg overflow-hidden border border-border/70 bg-muted shrink-0">
                      <img
                        src={item.uri}
                        alt={item.name}
                        className="size-full object-cover"
                      />
                      <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <Eye className="size-3.5 text-white" />
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-semibold text-foreground">
                        {item.name}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {item.size ? `${item.size} • Tap to preview` : "Tap to preview"}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemovePhoto(idx)}
                    aria-label={`Remove ${item.name}`}
                    className="text-muted-foreground hover:text-red-500 cursor-pointer p-1.5 shrink-0 transition-colors"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 3. DYNAMIC CATEGORY-SPECIFIC DETAILS (Fixes Bug: Auto details do not show for Workers' Comp) */}
      <div className="rounded-2xl border border-border/80 bg-card p-3.5 sm:p-4 shadow-xs space-y-3.5">
        <div className="flex items-center gap-2">
          <span className="flex size-5.5 items-center justify-center rounded-full bg-primary text-[10.5px] font-bold text-white shadow-2xs">
            3
          </span>
          <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
            {claimType === "wc" && "Workers' Compensation & Medical Clinic Details"}
            {claimType === "auto" && "Vehicle & Opposite Party Information"}
            {claimType === "gl" && "Damaged Property & Third-Party Owner Details"}
            {claimType === "equipment" && "Machinery & Rental Vendor Tag-Out Details"}
          </h3>
        </div>

        {/* WORKERS' COMP FIELDS */}
        {claimType === "wc" && (
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                <User className="size-3.5 text-primary" /> Injured Worker / Employee Name *
              </label>
              <Input
                value={injuredWorker}
                aria-invalid={Boolean(getVisibleFieldError("injuredWorker"))}
                onChange={(e) => {
                  setInjuredWorker(e.target.value)
                  markFieldTouched("injuredWorker")
                }}
                onBlur={() => markFieldTouched("injuredWorker")}
                placeholder="e.g. Carlos Rodriguez (Journeyman Carpenter)"
                className={`text-xs h-10 rounded-xl ${getVisibleFieldError("injuredWorker") ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
              />
              {getVisibleFieldError("injuredWorker") && (
                <p role="alert" className="text-[11px] font-medium text-destructive px-0.5">
                  {getVisibleFieldError("injuredWorker")}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  Body Part / Nature of Injury *
                </label>
                <Input
                  value={bodyPart}
                  aria-invalid={Boolean(getVisibleFieldError("bodyPart"))}
                  onChange={(e) => {
                    setBodyPart(e.target.value)
                    markFieldTouched("bodyPart")
                  }}
                  onBlur={() => markFieldTouched("bodyPart")}
                  placeholder="e.g. Left Wrist laceration, Back strain"
                  className={`text-xs h-10 rounded-xl ${getVisibleFieldError("bodyPart") ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
                />
                {getVisibleFieldError("bodyPart") && (
                  <p role="alert" className="text-[11px] font-medium text-destructive px-0.5">
                    {getVisibleFieldError("bodyPart")}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                  <Phone className="size-3 text-muted-foreground" /> Clinic Contact Phone
                </label>
                <Input
                  value={facilityPhone}
                  onChange={(e) => setFacilityPhone(e.target.value)}
                  placeholder="(213) 555-2825"
                  className="text-xs h-10 rounded-xl font-mono"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">
                Authorized Occupational Clinic or Hospital *
              </label>
              <Input
                value={treatmentFacility}
                aria-invalid={Boolean(getVisibleFieldError("treatmentFacility"))}
                onChange={(e) => {
                  setTreatmentFacility(e.target.value)
                  markFieldTouched("treatmentFacility")
                }}
                onBlur={() => markFieldTouched("treatmentFacility")}
                placeholder="Clinic name and street address"
                className={`text-xs h-10 rounded-xl ${getVisibleFieldError("treatmentFacility") ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
              />
              {getVisibleFieldError("treatmentFacility") && (
                <p role="alert" className="text-[11px] font-medium text-destructive px-0.5">
                  {getVisibleFieldError("treatmentFacility")}
                </p>
              )}
            </div>
          </div>
        )}

        {/* AUTO COLLISION FIELDS */}
        {claimType === "auto" && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  Company Driver Name *
                </label>
                <Input
                  value={companyDriver}
                  aria-invalid={Boolean(getVisibleFieldError("companyDriver"))}
                  onChange={(e) => {
                    setCompanyDriver(e.target.value)
                    markFieldTouched("companyDriver")
                  }}
                  onBlur={() => markFieldTouched("companyDriver")}
                  placeholder="e.g. Miguel Alvarez"
                  className={`text-xs h-10 rounded-xl ${getVisibleFieldError("companyDriver") ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
                />
                {getVisibleFieldError("companyDriver") && (
                  <p role="alert" className="text-[11px] font-medium text-destructive px-0.5">
                    {getVisibleFieldError("companyDriver")}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  Company Vehicle Unit # *
                </label>
                <Input
                  value={companyVehicleUnit}
                  aria-invalid={Boolean(getVisibleFieldError("companyVehicleUnit"))}
                  onChange={(e) => {
                    setCompanyVehicleUnit(e.target.value)
                    markFieldTouched("companyVehicleUnit")
                  }}
                  onBlur={() => markFieldTouched("companyVehicleUnit")}
                  placeholder="e.g. Ford F-550 Unit #24"
                  className={`text-xs h-10 rounded-xl ${getVisibleFieldError("companyVehicleUnit") ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
                />
                {getVisibleFieldError("companyVehicleUnit") && (
                  <p role="alert" className="text-[11px] font-medium text-destructive px-0.5">
                    {getVisibleFieldError("companyVehicleUnit")}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                <FileText className="size-3.5 text-primary" /> Police Report # (If Officer on Scene)
              </label>
              <Input
                value={policeReportNumber}
                onChange={(e) => setPoliceReportNumber(e.target.value)}
                placeholder="e.g. LAPD-26-881920"
                className="text-xs h-10 rounded-xl font-mono"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  Other Driver Full Name
                </label>
                <Input
                  value={otherDriverName}
                  aria-invalid={Boolean(getVisibleFieldError("otherDriverName"))}
                  onChange={(e) => {
                    setOtherDriverName(e.target.value)
                    markFieldTouched("otherDriverName")
                  }}
                  onBlur={() => markFieldTouched("otherDriverName")}
                  placeholder="e.g. Mark Johnson"
                  className={`text-xs h-10 rounded-xl ${getVisibleFieldError("otherDriverName") ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
                />
                {getVisibleFieldError("otherDriverName") && (
                  <p role="alert" className="text-[11px] font-medium text-destructive px-0.5">
                    {getVisibleFieldError("otherDriverName")}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  Other Driver Phone & Insurance Policy
                </label>
                <Input
                  value={otherDriverInsurance}
                  onChange={(e) => setOtherDriverInsurance(e.target.value)}
                  placeholder="e.g. State Farm #SF-99120"
                  className="text-xs h-10 rounded-xl font-mono"
                />
              </div>
            </div>
          </div>
        )}

        {/* GENERAL LIABILITY FIELDS */}
        {claimType === "gl" && (
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">
                Damaged Property / Structure Description *
              </label>
              <Input
                value={damagedProperty}
                aria-invalid={Boolean(getVisibleFieldError("damagedProperty"))}
                onChange={(e) => {
                  setDamagedProperty(e.target.value)
                  markFieldTouched("damagedProperty")
                }}
                onBlur={() => markFieldTouched("damagedProperty")}
                placeholder="e.g. Adjacent glass curtain wall, asphalt trench collapse"
                className={`text-xs h-10 rounded-xl ${getVisibleFieldError("damagedProperty") ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
              />
              {getVisibleFieldError("damagedProperty") && (
                <p role="alert" className="text-[11px] font-medium text-destructive px-0.5">
                  {getVisibleFieldError("damagedProperty")}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  Affected Property Owner / Representative
                </label>
                <Input
                  value={affectedPartyName}
                  onChange={(e) => setAffectedPartyName(e.target.value)}
                  placeholder="e.g. Sunset Medical Properties Mgr"
                  className="text-xs h-10 rounded-xl"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  Contact Phone / Email
                </label>
                <Input
                  value={affectedPartyPhone}
                  onChange={(e) => setAffectedPartyPhone(e.target.value)}
                  placeholder="(213) 555-7721"
                  className="text-xs h-10 rounded-xl font-mono"
                />
              </div>
            </div>
          </div>
        )}

        {/* EQUIPMENT LOSS FIELDS */}
        {claimType === "equipment" && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  Machinery / Equipment Name *
                </label>
                <Input
                  value={machineryName}
                  aria-invalid={Boolean(getVisibleFieldError("machineryName"))}
                  onChange={(e) => {
                    setMachineryName(e.target.value)
                    markFieldTouched("machineryName")
                  }}
                  onBlur={() => markFieldTouched("machineryName")}
                  placeholder="e.g. Telehandler Forklift, Scissor Lift"
                  className={`text-xs h-10 rounded-xl ${getVisibleFieldError("machineryName") ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
                />
                {getVisibleFieldError("machineryName") && (
                  <p role="alert" className="text-[11px] font-medium text-destructive px-0.5">
                    {getVisibleFieldError("machineryName")}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  Serial # / Asset Unit #
                </label>
                <Input
                  value={equipmentSerial}
                  onChange={(e) => setEquipmentSerial(e.target.value)}
                  placeholder="e.g. CAT-TH-9842"
                  className="text-xs h-10 rounded-xl font-mono"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">
                Rental Vendor / Service Contact
              </label>
              <Input
                value={rentalVendor}
                onChange={(e) => setRentalVendor(e.target.value)}
                placeholder="e.g. Sunbelt Rentals Yard (800-555-8736)"
                className="text-xs h-10 rounded-xl"
              />
            </div>
          </div>
        )}
      </div>

      {/* 4. Mandatory Safety & Legal Affirmations */}
      {claimType !== "wc" && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-3.5 sm:p-4 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <Gavel className="size-4 text-amber-700 dark:text-amber-400" />
            <h3 className="text-xs font-black uppercase tracking-wider text-amber-950 dark:text-amber-200">
              {language === "es" ? "4. Afirmaciones Legales Obligatorias" : "4. Mandatory Legal Affirmations"}
            </h3>
          </div>

          {/* Affirmation 1: EMS Offered */}
          <div
            onClick={() => setIsEMSConfirmed(!isEMSConfirmed)}
            className={`p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-3 shadow-2xs ${
              isEMSConfirmed
                ? "bg-card border-amber-500/40 ring-1 ring-amber-500/20"
                : "bg-muted/30 border-border/70 opacity-70"
            }`}
          >
            {isEMSConfirmed ? (
              <CheckSquare className="size-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            ) : (
              <Square className="size-5 text-muted-foreground shrink-0 mt-0.5" />
            )}
            <div className="text-xs space-y-0.5">
              <p className="font-bold text-foreground leading-snug">
                I certify that Emergency Medical Services (EMS) / clinic triage was offered or dispatched.
              </p>
              <p className="text-[10.5px] text-muted-foreground">
                Mandatory Cal/OSHA first aid & occupational health standard protocol affirmation.
              </p>
            </div>
          </div>

          {/* Affirmation 2: GC Notified */}
          <div
            onClick={() => setIsGCNotified(!isGCNotified)}
            className={`p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-3 shadow-2xs ${
              isGCNotified
                ? "bg-card border-amber-500/40 ring-1 ring-amber-500/20"
                : "bg-muted/30 border-border/70 opacity-70"
            }`}
          >
            {isGCNotified ? (
              <CheckSquare className="size-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            ) : (
              <Square className="size-5 text-muted-foreground shrink-0 mt-0.5" />
            )}
            <div className="text-xs space-y-0.5">
              <p className="font-bold text-foreground leading-snug">
                I have formally notified General Contractor Project Supervision ({activeJob.gcContact || "GC Lead Superintendent"}).
              </p>
              <p className="text-[10.5px] text-muted-foreground">
                Verbal notification registered for {activeJob.name}.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 5. What Happens When You Notify Your Broker */}
      <div className="rounded-2xl border border-primary/30 bg-primary/5 p-3.5 space-y-2.5 shadow-2xs">
        <div className="flex items-center gap-2">
          <Shield className="size-4 text-primary shrink-0" />
          <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">
            {language === "es" ? "Qué Ocurre al Notificar a tu Corredor" : "What Happens When You Notify Your Broker"}
          </h4>
        </div>
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          {language === "es"
            ? "Este formulario envía sus notas y fotos a John Grace, su corredor en Reliable Risk Management. Enviar esto NO presenta un reclamo ni notifica a la aseguradora. Siga todos los procedimientos de la empresa."
            : <>This form sends your incident notes and photos to <strong>John Grace</strong>, your insurance broker at Reliable Risk Management. Submitting this form <strong>does not file a claim, notify the insurance carrier, or fulfill any reporting requirements</strong>. Follow all company procedures without waiting on the broker.</>}
        </p>

        <label className="flex items-start gap-2 pt-1 cursor-pointer">
          <input
            type="checkbox"
            checked={isDisclaimerAcknowledged}
            onChange={(e) => setIsDisclaimerAcknowledged(e.target.checked)}
            className="rounded size-4 text-primary accent-primary cursor-pointer shrink-0 mt-0.5"
          />
          <span className="text-[11px] font-bold text-foreground leading-snug">
            {language === "es"
              ? "Entiendo que este formulario envía una notificación solo a mi corredor."
              : "I understand that this form sends an incident notification to my broker only."}
          </span>
        </label>
      </div>

      {/* Confirmation / Real Delivery Status */}
      {sendResult && (
        <div
          role="status"
          className={`rounded-2xl border p-3.5 text-xs space-y-2 ${
            sendResult.status === "synced"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-950 dark:text-emerald-200"
              : sendResult.status === "pending"
              ? "border-amber-500/40 bg-amber-500/10 text-amber-950 dark:text-amber-200"
              : "border-destructive/40 bg-destructive/10 text-destructive"
          }`}
        >
          <p className="font-bold leading-snug">{sendResult.message}</p>
          {sendResult.status !== "failed" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={closeModule}
              className="h-8 rounded-xl text-[11px] font-bold cursor-pointer bg-background"
            >
              Done
            </Button>
          )}
        </div>
      )}

      {/* Action Button: Send to Broker */}
      <div className="space-y-3 pt-1">
        <Button
          type="button"
          onClick={handleSubmitClaim}
          disabled={isSubmitting || (claimType !== "wc" && (!isEMSConfirmed || !isGCNotified)) || !isDisclaimerAcknowledged}
          className="w-full h-12 text-sm font-black bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 text-white shadow-md gap-2 rounded-2xl active:scale-98 transition-all cursor-pointer"
        >
          {isSubmitting ? (
            <span>{language === "es" ? "Enviando al Corredor..." : "Sending to Broker..."}</span>
          ) : (
            <>
              <Send className="size-4" />
              <span>{language === "es" ? "Enviar al Corredor" : "Send to Broker"}</span>
            </>
          )}
        </Button>

        {/* Chain of Custody Footer */}
        <div className="p-3 rounded-2xl bg-card border border-border/80 text-xs flex items-center justify-between text-muted-foreground">
          <span className="flex items-center gap-1.5 text-[11px] font-medium">
            <FileCheck2 className="size-3.5 text-rose-600 shrink-0" />
            Priority Broadcast: Boss Email &amp; Broker Desk
          </span>
          <span className="text-[10px] font-mono font-bold text-foreground shrink-0">INSTANT DISPATCH</span>
        </div>
      </div>

      {/* Lightbox Dialog for Evidence Photo Preview */}
      <Dialog open={Boolean(previewPhoto)} onOpenChange={(open) => !open && setPreviewPhoto(null)}>
        <DialogHeader>
          <DialogTitle className="text-sm font-bold text-foreground">
            {previewPhoto?.name || "Evidence Photo"}
          </DialogTitle>
        </DialogHeader>
        <div className="mt-2 rounded-2xl overflow-hidden bg-black/90 flex items-center justify-center max-h-[70vh]">
          {previewPhoto && (
            <img
              src={previewPhoto.uri}
              alt={previewPhoto.name}
              className="max-h-[65vh] max-w-full object-contain"
            />
          )}
        </div>
      </Dialog>
    </div>
  )
}


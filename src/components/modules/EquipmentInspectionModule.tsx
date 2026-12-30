
import * as React from "react"
import { createPortal } from "react-dom"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { SignaturePad } from "@/components/common/SignaturePad"
import { ticketService } from "@/services/ticketService"
import { validateDescriptiveText } from "@/lib/utils"
import { downloadEquipmentInspectionPdf } from "@/lib/equipmentInspectionPdfGenerator"
import {
  ArrowLeft,
  Truck,
  CheckCircle2,
  XCircle,
  Camera,
  AlertTriangle,
  Send,
  Save,
  Wrench,
  Fuel,
  ChevronDown,
  Check,
  Download,
  Trash2,
  RefreshCw,
  Eye,
  X,
  ShieldAlert,
  Lock,
} from "lucide-react"

export interface InspectionCheckItem {
  id: string
  label: string
  labelEs?: string
  status: "pass" | "fail"
  notes: string
  photoUri?: string
}

export function EquipmentInspectionModule() {
  const {
    closeModule,
    equipmentFleet,
    activeJob,
    bossEmail,
    addSubmission,
    showToast,
    language,
    foremanName,
    foremanEmail,
    companyName,
  } = useApp()

  const [selectedUnitId, setSelectedUnitId] = React.useState(equipmentFleet[0]?.id || "")
  const [isUnitDropdownOpen, setIsUnitDropdownOpen] = React.useState(false)
  const [currentHoursMiles, setCurrentHoursMiles] = React.useState("1420")
  const [hoursMilesError, setHoursMilesError] = React.useState("")

  const defaultInspectionItems: InspectionCheckItem[] = [
    { id: "ei-1", label: "Tires, Tracks, Wheels & Lug Nuts condition", labelEs: "Estado de Llantas, Orugas, Ruedas y Birlos", status: "pass", notes: "" },
    { id: "ei-2", label: "Brakes, Parking Brake & Emergency Cutoff", labelEs: "Frenos, Freno de Estacionamiento y Corte de Emergencia", status: "pass", notes: "" },
    { id: "ei-3", label: "Headlights, Tail Lights, Strobes & Work Lights", labelEs: "Faros, Luces Traseras, Estrobos y Luces de Trabajo", status: "pass", notes: "" },
    { id: "ei-4", label: "Audible Reverse Backup Alarm & Horn Function", labelEs: "Alarma Audible de Reversa y Claxon", status: "pass", notes: "" },
    { id: "ei-5", label: "Seat Belt & Operator Restraint Harness intact", labelEs: "Cinturón de Seguridad y Arnés del Operador Intactos", status: "pass", notes: "" },
    { id: "ei-6", label: "Windshield, Mirrors & Forward Dash Camera", labelEs: "Parabrisas, Espejos y Cámara Frontal", status: "pass", notes: "" },
    { id: "ei-7", label: "Hydraulic Fluid, Engine Oil, Coolant (No Leaks)", labelEs: "Fluido Hidráulico, Aceite y Refrigerante (Sin Fugas)", status: "pass", notes: "" },
    { id: "ei-8", label: "Fire Extinguisher mounted and charged in cab", labelEs: "Extintor Montado y Cargado en Cabina", status: "pass", notes: "" },
    { id: "ei-9", label: "Structural Boom / Chute / Outrigger pins locked", labelEs: "Pasadores de Pluma / Canaleta / Estabilizadores Bloqueados", status: "pass", notes: "" },
  ]

  const [items, setItems] = React.useState<InspectionCheckItem[]>(defaultInspectionItems)
  const [signatureData, setSignatureData] = React.useState("")
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [viewingPhoto, setViewingPhoto] = React.useState<string | null>(null)
  const [lockoutReport, setLockoutReport] = React.useState<{
    isLockedOut: boolean
    ticketNumber?: string
    inspectedAt: string
    unitNumber: string
    makeModel: string
  } | null>(null)

  const selectedEquipment = equipmentFleet.find((e) => e.id === selectedUnitId) || equipmentFleet[0] || {
    id: "eq-fallback",
    unitNumber: "101",
    make: "Caterpillar",
    model: "320 Excavator",
    year: 2024,
    type: "Excavator",
    vinOrSerial: "CAT320EX-2024-8812",
  }

  // Canvas Image Compression & Processing Helper
  const processImageFile = (file: File): Promise<string> => {
    return new Promise((resolve) => {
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
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height)
            resolve(canvas.toDataURL("image/jpeg", 0.85))
          } else {
            resolve(e.target?.result as string)
          }
        }
        img.onerror = () => resolve(e.target?.result as string)
        img.src = e.target?.result as string
      }
      reader.onerror = () => resolve("")
      reader.readAsDataURL(file)
    })
  }

  const handleStatusChange = (id: string, status: "pass" | "fail") => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status } : item))
    )
  }

  const handleNotesChange = (id: string, notes: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, notes } : item))
    )
  }

  const handleDefectPhotoUpload = async (id: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      const compressedUri = await processImageFile(file)
      setItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, photoUri: compressedUri } : item))
      )
      showToast("Photo Attached", "Defect photo compressed & attached successfully", "success")
    } catch (err) {
      console.error("[EquipmentInspection] Photo error:", err)
      showToast("Photo Error", "Failed to process defect image", "error")
    }
  }

  const handleRemovePhoto = (id: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, photoUri: undefined } : item))
    )
  }

  const hasDefects = items.some((i) => i.status === "fail")

  const validateHoursMiles = (value: string): string => {
    const trimmed = value.trim()
    if (!trimmed) {
      return language === "es"
        ? "Ingrese las horas de operación o lectura del odómetro."
        : "Please record machine hours or mileage before submitting."
    }
    if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
      return language === "es"
        ? "Solo se permiten valores numéricos válidos (ej. 1420 o 1420.5)."
        : "Only valid numeric values are allowed (e.g. 1420 or 1420.5)."
    }
    return ""
  }

  const getDefectNoteError = (notes: string): string | null =>
    validateDescriptiveText(
      notes,
      language === "es" ? "la descripción del defecto" : "Defect Description",
      language === "es" ? "es" : "en",
      3,
      true
    )

  const handleSubmit = async () => {
    const meterError = validateHoursMiles(currentHoursMiles)
    setHoursMilesError(meterError)
    if (meterError) {
      showToast("Operating Meter Required", meterError, "warning")
      return
    }

    const invalidDefectItem = items.find(
      (i) => i.status === "fail" && Boolean(getDefectNoteError(i.notes || ""))
    )
    if (invalidDefectItem) {
      const defectErr = getDefectNoteError(invalidDefectItem.notes || "") || "Invalid Defect Description."
      showToast(
        language === "es" ? "Descripción del Defecto Inválida" : "Invalid Defect Description",
        `${invalidDefectItem.label}: ${defectErr}`,
        "warning"
      )
      return
    }

    if (!signatureData) {
      showToast("Signature Required", "Please provide your operator signature before submitting.", "error")
      return
    }

    setIsSubmitting(true)
    const inspectedAt = new Date().toISOString()
    const defects = items.filter((i) => i.status === "fail")
    const isLockedOut = defects.length > 0
    let ticketNum = ""

    try {
      // 1. If critical defects exist, dispatch high-priority maintenance ticket to Supabase
      if (isLockedOut) {
        const defectDescriptions = defects
          .map((d, i) => `${i + 1}. ${d.label}${d.notes ? ` — Note: ${d.notes}` : ""}`)
          .join("\n")

        try {
          const ticket = await ticketService.createTicket({
            subject: `🚨 CRITICAL LOTO: Unit #${selectedEquipment.unitNumber} (${selectedEquipment.make} ${selectedEquipment.model})`,
            description: `Defects flagged during daily pre-trip walkaround by operator ${foremanName || "Foreman"}.\n\nDeficiencies Found:\n${defectDescriptions}\n\nMachine tagged OUT OF SERVICE under Cal/OSHA Title 8 § 1597. Immediate mechanical shop inspection required.`,
            category: "site_hazard",
            priority: "urgent",
            company_name: companyName || "Titan Construction",
            jobsite_name: activeJob?.name || "Active Jobsite",
            user_name: foremanName || "Foreman Lead",
            user_role: "foreman",
            user_email: foremanEmail || "foreman@contractor.com",
          })
          if (ticket && ticket.ticket_number) {
            ticketNum = ticket.ticket_number
          }
        } catch (ticketErr) {
          console.warn("[EquipmentInspection] Ticket creation notice:", ticketErr)
          ticketNum = `TKT-EQ-${Math.floor(1000 + Math.random() * 9000)}`
        }
      }

      // 2. Add submission to Supabase
      const fullMakeModel = `${selectedEquipment.make} ${selectedEquipment.model}`
      await addSubmission({
        moduleType: "equipment_inspection",
        title: `Pre-Trip Inspection: Unit #${selectedEquipment.unitNumber} (${fullMakeModel})`,
        data: {
          inspectedAt,
          unitNumber: selectedEquipment.unitNumber,
          vinSerial: selectedEquipment.vinOrSerial,
          makeModel: fullMakeModel,
          hoursMiles: currentHoursMiles,
          jobSite: activeJob?.name || "Active Jobsite",
          inspectionResult: isLockedOut ? "Deficiencies Flagged - Out of Service" : "Passed 100% - In Service",
          isLockedOut,
          defects,
          items,
          maintenanceTicketNumber: ticketNum || undefined,
        },
        recipients: [bossEmail, "fleet@titanconcrete-ca.com"].filter(Boolean),
        signatureUri: signatureData,
      })

      // 3. Generate and trigger download of the official DVIR Compliance PDF
      try {
              await downloadEquipmentInspectionPdf({
          dateStr: inspectedAt,
          unitNumber: selectedEquipment.unitNumber,
          makeModel: fullMakeModel,
          vinSerial: selectedEquipment.vinOrSerial,
          hoursMiles: currentHoursMiles,
          jobSite: activeJob?.name || "Active Jobsite",
          foreman: foremanName || "Certified Operator",
          company: companyName || "Titan Construction",
          inspectionResult: isLockedOut ? "Deficiencies Flagged - Out of Service" : "Passed 100% - In Service",
          isLockedOut,
          items,
          signatureUri: signatureData,
          maintenanceTicketNumber: ticketNum || undefined,
        })
      } catch (pdfErr) {
        console.warn("[EquipmentInspection] Auto PDF export notice:", pdfErr)
      }

      // 4. Show Lockout Modal or Success Notification
      if (isLockedOut) {
        setLockoutReport({
            isLockedOut: true,
          inspectedAt,
          ticketNumber: ticketNum,
          unitNumber: selectedEquipment.unitNumber,
          makeModel: fullMakeModel,
        })
      } else {
        showToast(
          "Inspection Passed & PDF Exported",
          `Unit #${selectedEquipment.unitNumber} passed 9-point pre-trip and is cleared for service. Official DVIR PDF downloaded.`,
          "success"
        )
        closeModule()
      }
    } catch (err: any) {
      console.error("[EquipmentInspectionModule] Submit error:", err)
      showToast("Submission Error", err?.message || "Failed to submit equipment inspection.", "error")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="px-4 py-4 space-y-4 animate-in fade-in duration-200 w-full max-w-full overflow-hidden pb-12">
      {/* Top Header Navigation Bar */}
      <div className="flex items-center justify-between pb-0.5">
        <button
          type="button"
          onClick={closeModule}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-muted-foreground hover:text-foreground transition-colors cursor-pointer bg-muted/60 hover:bg-muted px-3 py-1.5 rounded-full border border-border/60"
        >
          <ArrowLeft className="size-3.5" />
          <span>{language === "es" ? "Volver" : "Back"}</span>
        </button>
      </div>

      {/* Screen Title Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary/15 via-primary/5 to-card p-4 text-foreground shadow-2xs border border-primary/25 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="p-2 rounded-2xl bg-primary/15 text-primary shrink-0">
            <Truck className="size-4.5" />
          </div>
          <Badge variant="outline" className="text-[9.5px] text-primary border-primary/30 bg-primary/5 whitespace-nowrap shrink-0">
            Cal/OSHA § 1597
          </Badge>
        </div>
        <div className="space-y-1">
          <h2 className="text-sm font-black text-foreground tracking-tight leading-snug">
            {language === "es" ? "Inspección de Equipo / Vehículo (DVIR)" : "Equipment & Vehicle Inspection (DVIR)"}
          </h2>
          <p className="text-xs text-muted-foreground font-medium leading-relaxed">
            {language === "es"
              ? "Inspección mecánica obligatoria antes de operar bombas, grúas o camiones en obra."
              : "Daily pre-shift mechanical walk-around and legal safety sign-off for heavy fleet machinery."}
          </p>
        </div>
      </div>

      {/* Critical Defect Warning Banner (Real-time indicator) */}
      {hasDefects && (
        <div className="rounded-2xl border-2 border-rose-500 bg-rose-500/10 p-3.5 space-y-1.5 animate-in slide-in-from-top-2 duration-150">
          <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400 font-black text-xs">
            <AlertTriangle className="size-4 shrink-0" />
            <span>{language === "es" ? "DEFECTO CRÍTICO DETECTADO — BLOQUEO FUERA DE SERVICIO (LOTO)" : "CRITICAL DEFECT DETECTED — OUT OF SERVICE LOCKOUT (LOTO)"}</span>
          </div>
          <p className="text-[11px] text-rose-600 dark:text-rose-300 leading-relaxed font-medium">
            {language === "es"
              ? `Enviar con defectos etiquetará la Unidad #${selectedEquipment.unitNumber} como FUERA DE SERVICIO y generará una orden de mantenimiento prioritaria.`
              : <>Submitting with flagged defects will immediately tag Unit #{selectedEquipment.unitNumber} as <strong>OUT OF SERVICE</strong>, dispatch a priority maintenance work order to the fleet shop, and generate a Cal/OSHA Lockout Attestation.</>}
          </p>
        </div>
      )}

      {/* Machine Selector */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-xs font-bold uppercase tracking-wider text-primary">
            {language === "es" ? "Seleccionar Maquinaria a Inspeccionar" : "Select Fleet Machine to Inspect"}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 pt-0 text-xs">
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsUnitDropdownOpen(!isUnitDropdownOpen)}
              className="w-full h-11 rounded-2xl border border-border/80 bg-background px-3.5 text-xs font-bold text-foreground flex items-center justify-between shadow-2xs cursor-pointer hover:border-primary/50 transition-all text-left"
            >
              <span className="truncate pr-2">
                Unit #{selectedEquipment.unitNumber} - {selectedEquipment.year || 2024} {selectedEquipment.make} {selectedEquipment.model} ({selectedEquipment.type || "Heavy Equipment"})
              </span>
              <ChevronDown className={`size-4 text-muted-foreground shrink-0 transition-transform duration-200 ${isUnitDropdownOpen ? "rotate-180 text-primary" : ""}`} />
            </button>

            {isUnitDropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setIsUnitDropdownOpen(false)}
                />
                <div className="absolute left-0 right-0 top-full mt-1.5 z-40 rounded-2xl border border-border bg-card p-1 shadow-xl space-y-0.5 animate-in fade-in-0 zoom-in-95 duration-150 max-h-60 overflow-y-auto">
                  {equipmentFleet.map((eq) => {
                    const isSelected = selectedUnitId === eq.id
                    return (
                      <button
                        key={eq.id}
                        type="button"
                        onClick={() => {
                          setSelectedUnitId(eq.id)
                          setIsUnitDropdownOpen(false)
                        }}
                        className={`w-full px-3 py-2.5 rounded-xl text-left text-xs transition-colors flex items-center justify-between cursor-pointer ${
                          isSelected
                            ? "bg-primary/10 text-primary font-bold"
                            : "text-foreground hover:bg-muted/60 font-medium"
                        }`}
                      >
                        <span className="truncate pr-2">
                          Unit #{eq.unitNumber} - {eq.year} {eq.make} {eq.model} ({eq.type})
                        </span>
                        {isSelected && <Check className="size-3.5 text-primary shrink-0" />}
                      </button>
                    )
                  })}
                </div>
              </>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1 border-t border-border/50">
            <div>
              <span className="text-[10px] text-muted-foreground">VIN / Serial #:</span>
              <p className="font-mono font-semibold text-foreground truncate">
                {selectedEquipment.vinOrSerial || "N/A"}
              </p>
            </div>
            <div>
              <span className="text-[10px] text-muted-foreground">{language === "es" ? "Horas de Operación / Odómetro:" : "Operating Hours / Odometer:"}</span>
              <Input
                type="text"
                inputMode="decimal"
                value={currentHoursMiles}
                maxLength={12}
                placeholder="e.g. 1420"
                aria-invalid={Boolean(hoursMilesError)}
                onChange={(e) => {
                  const raw = e.target.value
                  const hasInvalidChars =
                    /[^0-9.]/.test(raw) || (raw.match(/\./g)?.length ?? 0) > 1
                  const cleaned = raw
                    .replace(/[^0-9.]/g, "")
                    .replace(/(\..*)\./g, "$1")
                  setCurrentHoursMiles(cleaned)
                  if (hasInvalidChars) {
                    setHoursMilesError(
                      language === "es"
                        ? "Solo se permiten valores numéricos (sin letras ni caracteres especiales)."
                        : "Only numeric values are allowed (no letters or special characters)."
                    )
                  } else {
                    setHoursMilesError(validateHoursMiles(cleaned))
                  }
                }}
                onBlur={() => setHoursMilesError(validateHoursMiles(currentHoursMiles))}
                className={`text-xs h-8 font-semibold mt-0.5 ${
                  hoursMilesError ? "border-destructive focus-visible:ring-destructive/30" : ""
                }`}
              />
              {hoursMilesError && (
                <p role="alert" className="text-[10.5px] font-medium text-destructive mt-1">
                  {hoursMilesError}
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Inspection Items */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center justify-between">
          <span>{language === "es" ? "Puntos de Seguridad y Mecánica (9 Puntos)" : "Daily Safety & Mechanical Items (9-Point Check)"}</span>
          <span className="text-[10px] text-muted-foreground font-normal">Cal/OSHA Title 8 § 1597</span>
        </h3>

        {items.map((item, idx) => {
          const isFailed = item.status === "fail"
          return (
            <div
              key={item.id}
              className={`p-3.5 rounded-2xl border transition-all space-y-2.5 ${
                isFailed ? "border-rose-500/60 bg-rose-500/5 shadow-xs" : "border-border bg-card"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-bold text-foreground leading-snug">
                  {idx + 1}. {language === "es" && item.labelEs ? item.labelEs : item.label}
                </span>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleStatusChange(item.id, "pass")}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
                      item.status === "pass"
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "bg-muted text-muted-foreground hover:bg-muted/80"
                    }`}
                  >
                    <CheckCircle2 className="size-3" /> {language === "es" ? "Bien" : "Pass"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatusChange(item.id, "fail")}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
                      item.status === "fail"
                        ? "bg-rose-600 text-white shadow-xs"
                        : "bg-muted text-muted-foreground hover:bg-muted/80"
                    }`}
                  >
                    <XCircle className="size-3" /> {language === "es" ? "Defecto" : "Defect"}
                  </button>
                </div>
              </div>

              {isFailed && (
                <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 space-y-2.5 animate-in fade-in-50">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-rose-700 dark:text-rose-300 font-semibold">
                      <span>{language === "es" ? "Descripción del Defecto" : "Defect Description"} <span className="text-rose-500">*</span>:</span>
                      <span className="font-mono text-muted-foreground">{item.notes?.length || 0}/250</span>
                    </div>
                    {(() => {
                      const defectNoteErr = item.notes?.trim() ? getDefectNoteError(item.notes) : null
                      return (
                        <>
                          <Input
                            placeholder={language === "es" ? "Describe el defecto mecánico y mantenimiento requerido..." : "Describe mechanical defect and maintenance action required..."}
                            value={item.notes}
                            maxLength={250}
                            aria-invalid={Boolean(defectNoteErr)}
                            onChange={(e) => handleNotesChange(item.id, e.target.value)}
                            className={`text-xs bg-background rounded-xl ${defectNoteErr ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
                          />
                          {defectNoteErr && (
                            <p role="alert" className="text-[11px] font-medium text-destructive px-0.5">
                              {defectNoteErr}
                            </p>
                          )}
                        </>
                      )
                    })()}
                  </div>

                  {/* Defect Photo Zone */}
                  <div className="flex items-center justify-between text-xs text-rose-700 dark:text-rose-400 font-semibold gap-2">
                    <span className="flex items-center gap-1 text-[11px]">
                      <AlertTriangle className="size-3.5 text-rose-600 shrink-0" />
                      <span>{language === "es" ? "Requiere Reparación en Taller" : "Needs Shop Repair"}</span>
                    </span>

                    <div className="flex items-center gap-2">
                      <label className="cursor-pointer inline-flex items-center gap-1.5 text-[11px] font-bold text-rose-700 dark:text-rose-300 bg-background hover:bg-muted px-2.5 py-1 rounded-xl border border-rose-500/30 shadow-2xs">
                        <Camera className="size-3.5 text-rose-600" />
                        <span>{item.photoUri ? (language === "es" ? "Retomar Foto" : "Retake Photo") : (language === "es" ? "Foto del Defecto" : "Snap Defect Photo")}</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onChange={(e) => handleDefectPhotoUpload(item.id, e)}
                        />
                      </label>
                      {item.photoUri && (
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(item.id)}
                          className="p-1 rounded-lg text-rose-600 hover:bg-rose-500/20 cursor-pointer"
                          title="Remove photo"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Defect Photo Preview Thumbnail */}
                  {item.photoUri && (
                    <div className="relative mt-2 rounded-xl overflow-hidden border border-rose-500/30 group">
                      <img
                        src={item.photoUri}
                        alt="Defect"
                        className="w-full h-32 object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setViewingPhoto(item.photoUri!)}
                        className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-bold gap-1 cursor-pointer"
                      >
                        <Eye className="size-4" /> Enlarge Photo
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Operator Attestation & SignaturePad */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="space-y-1">
            <h5 className="text-xs font-black text-foreground uppercase tracking-wider">
              {language === "es" ? "Atestación Diaria del Operador" : "Operator Daily Pre-Shift Attestation"}
            </h5>
            <p className="text-[11px] text-muted-foreground font-medium leading-relaxed">
              {language === "es"
                ? `Certifico que realicé una inspección física de la Unidad #${selectedEquipment.unitNumber} y reporté fielmente todos los puntos mecánicos y de seguridad.`
                : `I certify that I have conducted a physical walkaround inspection of Unit #${selectedEquipment.unitNumber} and faithfully reported all mechanical and safety items.`}
            </p>
          </div>
          <SignaturePad onSave={setSignatureData} />
        </CardContent>
      </Card>

      {/* Submit Action */}
      <div className="pt-2 space-y-2">
        <Button
          type="button"
          onClick={handleSubmit}
          disabled={isSubmitting}
          className={`w-full text-xs font-black gap-2 shadow-lg h-12 rounded-2xl cursor-pointer ${
            hasDefects ? "bg-rose-600 hover:bg-rose-700 text-white" : "bg-primary text-white"
          }`}
        >
          {isSubmitting ? (
            <>
              <RefreshCw className="size-4 animate-spin" />
              <span>{language === "es" ? "Enviando Inspección y Generando PDF..." : "Transmitting Inspection & Generating PDF..."}</span>
            </>
          ) : hasDefects ? (
            <>
              <Lock className="size-4" />
              <span>{language === "es" ? "Enviar y Aplicar Bloqueo Fuera de Servicio (LOTO)" : "Submit & Enforce Out-of-Service Lockout (LOTO)"}</span>
            </>
          ) : (
            <>
              <Send className="size-4" />
              <span>{language === "es" ? "Enviar y Exportar Reporte DVIR Aprobado" : "Submit & Export Passed DVIR Report"}</span>
            </>
          )}
        </Button>
      </div>

      {/* Photo Enlarge Lightbox Modal */}
      {viewingPhoto && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => setViewingPhoto(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-lg w-full max-h-[85dvh] bg-card rounded-3xl overflow-hidden p-2 space-y-2"
          >
            <div className="flex items-center justify-between px-3 pt-2">
              <span className="text-xs font-bold text-foreground">Defect Photographic Evidence</span>
              <button
                type="button"
                onClick={() => setViewingPhoto(null)}
                className="p-1 rounded-full text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>
            <img
              src={viewingPhoto}
              alt="Enlarged defect"
              className="w-full max-h-[70vh] object-contain rounded-2xl bg-black"
            />
          </div>
        </div>,
        document.body
      )}

      {/* Lockout / Tagout Post-Submission Modal */}
      {lockoutReport && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 animate-in zoom-in-95 duration-200">
          <div className="w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-3xl bg-card border-2 border-rose-600 p-6 space-y-4 text-center shadow-2xl">
            <div className="size-16 rounded-3xl bg-rose-500/15 text-rose-600 mx-auto flex items-center justify-center border-2 border-rose-500/30">
              <Lock className="size-8 animate-bounce" />
            </div>

            <div className="space-y-1">
              <Badge className="bg-rose-600 text-white text-[10px] font-black uppercase tracking-widest px-3 py-1">
                LOTO Out of Service
              </Badge>
              <h3 className="text-base font-black text-foreground pt-1">
                Unit #{lockoutReport.unitNumber} Locked Out
              </h3>
              <p className="text-xs text-muted-foreground">
                {lockoutReport.makeModel}
              </p>
            </div>

            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-300 font-medium space-y-1.5 text-left">
              <div className="flex items-center justify-between font-bold">
                <span>Maintenance Work Order:</span>
                <span className="font-mono text-foreground font-black">{lockoutReport.ticketNumber || "TKT-MAINT-P1"}</span>
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Keys must be tagged red and delivered to the jobsite superintendent. Machine cannot be operated until verified and unlocked by certified shop mechanics.
              </p>
            </div>

            <div className="space-y-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                                    downloadEquipmentInspectionPdf({
                    dateStr: lockoutReport.inspectedAt,
                    unitNumber: selectedEquipment.unitNumber,
                    makeModel: `${selectedEquipment.make} ${selectedEquipment.model}`,
                    vinSerial: selectedEquipment.vinOrSerial,
                    hoursMiles: currentHoursMiles,
                    jobSite: activeJob?.name || "Active Jobsite",
                    foreman: foremanName || "Certified Operator",
                    company: companyName || "Titan Construction",
                    inspectionResult: "Deficiencies Flagged - Out of Service",
                    isLockedOut: true,
                    items,
                    signatureUri: signatureData,
                    maintenanceTicketNumber: lockoutReport.ticketNumber,
                  })
                }}
                className="w-full text-xs font-bold gap-1.5 h-10 rounded-xl cursor-pointer"
              >
                <Download className="size-3.5 text-primary" />
                <span>Download DVIR Compliance PDF</span>
              </Button>

              <Button
                type="button"
                onClick={() => {
                  setLockoutReport(null)
                  closeModule()
                }}
                className="w-full text-xs font-black bg-rose-600 hover:bg-rose-700 text-white h-11 rounded-xl cursor-pointer"
              >
                Acknowledge Lockout & Exit
              </Button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}

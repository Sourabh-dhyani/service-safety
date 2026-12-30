import * as React from "react"
import { useApp } from "@/context/AppContext"
import { coiService } from "@/services/coiService"
import {
  getCustomerCoiRequestInbox,
  sendCustomerCoiRequestToServiceInbox,
} from "@/services/brandedEmailService"
import { validateLegalEntityName, validatePersonName } from "@/lib/utils"
import { downloadAcord25Pdf } from "@/lib/acord25Generator"
import type { CoiRequestRecord } from "@/types"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { InvisibleAIPill } from "@/components/common/InvisibleAIPill"
import {
  ArrowLeft,
  FileCheck2,
  Building,
  Mail,
  Send,
  ShieldCheck,
  MapPin,
  Clock,
  Zap,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Users,
  FileText,
  Loader2,
} from "lucide-react"

export function CustomerCOIModule() {
  const {
    closeModule,
    activeJob,
    jobsites,
    setActiveJobId,
    companyName,
    foremanName,
    bossEmail,
    brokerEmail,
    showToast,
    role,
    language,
  } = useApp()
  const coiRequestInbox = getCustomerCoiRequestInbox(brokerEmail)

  // Tab State
  const [activeTab, setActiveTab] = React.useState<"new" | "history">(role === "boss" ? "history" : "new")

  // Form State - dynamically seeded from the active jobsite from Supabase
  const [holderName, setHolderName] = React.useState(activeJob.gcCompany || "")
  const [holderNameTouched, setHolderNameTouched] = React.useState(false)
  const [holderAddress, setHolderAddress] = React.useState(
    activeJob.address && activeJob.cityStateZip
      ? `${activeJob.address}, ${activeJob.cityStateZip}`
      : activeJob.address || ""
  )
  const [holderContactName, setHolderContactName] = React.useState(activeJob.gcContact || "")
  const [holderContactNameTouched, setHolderContactNameTouched] = React.useState(false)
  const [deliveryEmail, setDeliveryEmail] = React.useState(activeJob.gcEmail || "")
  const [ccList, setCcList] = React.useState<string[]>([bossEmail].filter(Boolean))
  const [newCcEmail, setNewCcEmail] = React.useState("")

  // Coverages Requested
  const [gl, setGl] = React.useState(true)
  const [wc, setWc] = React.useState(true)
  const [auto, setAuto] = React.useState(true)
  const [umbrella, setUmbrella] = React.useState(true)

  // Endorsements
  const [additionalInsured, setAdditionalInsured] = React.useState(true)
  const [waiverSubrogation, setWaiverSubrogation] = React.useState(true)
  const [primaryNonContributory, setPrimaryNonContributory] = React.useState(true)

  const [urgency, setUrgency] = React.useState<"normal" | "crew_stopped">("normal")
  const [specialWording, setSpecialWording] = React.useState(
    "Include Primary & Non-Contributory wording and Waiver of Subrogation in favor of General Contractor."
  )
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [showRequestConfirmation, setShowRequestConfirmation] = React.useState(false)
  const [requestRoutingStatus, setRequestRoutingStatus] = React.useState<"routed" | "failed" | null>(null)

  // History State
  const [history, setHistory] = React.useState<CoiRequestRecord[]>([])
  const [isLoadingHistory, setIsLoadingHistory] = React.useState(false)

  React.useEffect(() => {
    if (activeJob) {
      setHolderName(activeJob.gcCompany || "")
      setHolderNameTouched(false)
      setHolderAddress(
        activeJob.address && activeJob.cityStateZip
          ? `${activeJob.address}, ${activeJob.cityStateZip}`
          : activeJob.address || ""
      )
      setHolderContactName(activeJob.gcContact || "")
      setHolderContactNameTouched(false)
      setDeliveryEmail(activeJob.gcEmail || "")
    }
    loadHistory()
  }, [activeJob?.id, role])

  const loadHistory = async () => {
    setIsLoadingHistory(true)
    // Both Boss and Foreman see their active site requests by default, but Boss can also see site badge
    const siteFilter = activeJob?.id
    const data = await coiService.fetchRequests(siteFilter)
    setHistory(data)
    setIsLoadingHistory(false)
  }

  const handleAddCc = () => {
    if (!newCcEmail || !newCcEmail.includes("@")) {
      showToast("Invalid Email", "Please enter a valid email address.", "warning")
      return
    }
    if (!ccList.includes(newCcEmail.trim())) {
      setCcList([...ccList, newCcEmail.trim()])
    }
    setNewCcEmail("")
  }

  const handleRemoveCc = (email: string) => {
    setCcList(ccList.filter((e) => e !== email))
  }

  const holderNameValidation = validateLegalEntityName(holderName)
  const showHolderNameError =
    Boolean(holderNameValidation) && (holderNameTouched || holderName.trim().length > 0)
  const holderContactNameValidation = validatePersonName(
    holderContactName,
    "Attention Person",
    language
  )
  const showHolderContactNameError =
    Boolean(holderContactNameValidation) &&
    (holderContactNameTouched || holderContactName.trim().length > 0)

  const handleSubmitCOI = async () => {
    setHolderNameTouched(true)
    if (holderNameValidation) {
      showToast("Invalid Legal Name", holderNameValidation, "warning")
      return
    }
    setHolderContactNameTouched(true)
    if (holderContactNameValidation) {
      showToast(
        language === "es" ? "Nombre de contacto no válido" : "Invalid Attention Person",
        holderContactNameValidation,
        "warning"
      )
      return
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!deliveryEmail.trim() || !emailRegex.test(deliveryEmail.trim())) {
      showToast("Invalid Email", "Please provide a valid delivery email address (e.g. pm@contractor.com).", "warning")
      return
    }

    setIsSubmitting(true)

    try {
      const request = await coiService.submitRequest({
        companyName: companyName || "Titan Concrete & Masonry Contractors LLC",
        jobSiteId: activeJob.id || "TST-2026-TEST",
        jobSiteName: activeJob.name,
        jobNumber: activeJob.jobNumber || "TST-2026",
        requestedByName: role === "boss" ? "Office Management" : (foremanName || "Rohan"),
        requestedByRole: role === "boss" ? "boss" : "foreman",
        holderName: holderName.trim(),
        holderAddress: holderAddress.trim(),
        holderContactName: holderContactName.trim(),
        holderEmail: deliveryEmail.trim(),
        ccEmails: ccList,
        coverages: {
          gl,
          wc,
          auto,
          umbrella,
          glLimit: "$1M Occ / $2M Agg",
          autoLimit: "$1M CSL",
          umbrellaLimit: "$5M Excess",
          wcLimit: "$1M Statutory",
        },
        endorsements: {
          additionalInsured,
          waiverSubrogation,
          primaryNonContributory,
        },
        urgency,
        notes: specialWording.trim(),
      })

      const routed = await sendCustomerCoiRequestToServiceInbox(request, coiRequestInbox)
      setRequestRoutingStatus(routed ? "routed" : "failed")
      showToast(
        routed
          ? (language === "es" ? "Solicitud enviada" : "Request Sent")
          : (language === "es" ? "Solicitud guardada; envío fallido" : "Request Saved; Delivery Failed"),
        routed
          ? (language === "es"
            ? "Nuestro equipo se comunicará contigo pronto."
            : "Our team will be in touch shortly.")
          : (language === "es"
            ? "La solicitud está guardada, pero no se pudo enviar la notificación. Contacta al soporte."
            : "The request is saved, but the notification could not be sent. Please contact support."),
        routed ? "success" : "error"
      )

      setShowRequestConfirmation(true)
      await loadHistory()
      setActiveTab("history")
    } catch (err: any) {
      console.error("[CustomerCOIModule] Submit error:", err)
      showToast("Submission Error", err?.message || "Could not transmit request", "error")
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
          className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer py-1"
        >
          <ArrowLeft className="size-4" />
          <span>{language === "es" ? "Volver" : "Back"}</span>
        </button>
        <span className="text-[11px] font-mono text-muted-foreground tracking-wider uppercase font-semibold">
          MOD-COI-01
        </span>
      </div>

      {/* Screen Title Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary/15 via-primary/5 to-card p-3.5 sm:p-4 text-foreground shadow-2xs border border-primary/25 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className="inline-flex items-center font-mono font-bold text-[10px] bg-primary text-white px-2 py-0.5 rounded-full shadow-2xs">
                ACORD 25
              </span>
              <span className="text-[11px] text-muted-foreground font-semibold">
                {language === "es" ? "Cumplimiento de Seguros" : "Insurance Compliance"}
              </span>
            </div>
            <h2 className="text-base font-black text-foreground tracking-tight leading-snug">
              {language === "es" ? "Solicitud de Certificado COI" : "Customer COI Request"}
            </h2>
            <p className="text-xs text-muted-foreground font-medium leading-relaxed mt-0.5 line-clamp-2">
              {language === "es"
                ? "Esta es una solicitud. Nuestro equipo la revisará y dará seguimiento sobre la emisión y entrega del certificado."
                : "This is a request. Our team will review it and follow up about certificate issuance and delivery."}
            </p>
          </div>
          <Badge variant="outline" className="text-[10px] font-bold bg-background/80 shrink-0 border-primary/30 mt-0.5">
            {activeJob.jobNumber || "TST-2026"}
          </Badge>
        </div>
      </div>

      {/* Role-Adaptive Tab Switcher */}
      {role === "boss" ? (
        <div className="grid grid-cols-2 p-1 rounded-xl bg-muted/60 border border-border/60 text-xs font-semibold gap-1">
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`py-2 px-2 rounded-lg text-center transition-all truncate ${
              activeTab === "history"
                ? "bg-background text-foreground shadow-xs font-bold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {language === "es" ? `Monitor en Vivo (${history.length})` : `Live Monitor (${history.length})`}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowRequestConfirmation(false)
              setActiveTab("new")
            }}
            className={`py-2 px-2 rounded-lg text-center transition-all truncate ${
              activeTab === "new"
                ? "bg-background text-foreground shadow-xs font-bold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {language === "es" ? "+ Crear Solicitud" : "+ Create Request"}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 p-1 rounded-xl bg-muted/60 border border-border/60 text-xs font-semibold gap-1">
          <button
            type="button"
            onClick={() => {
              setShowRequestConfirmation(false)
              setActiveTab("new")
            }}
            className={`py-2 px-2 rounded-lg text-center transition-all truncate leading-tight ${
              activeTab === "new"
                ? "bg-background text-foreground shadow-xs font-bold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {language === "es" ? "Enviar Solicitud" : "Submit Request"}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`py-2 px-2 rounded-lg text-center transition-all truncate leading-tight ${
              activeTab === "history"
                ? "bg-background text-foreground shadow-xs font-bold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {language === "es" ? `Estado de Obra (${history.length})` : `Site Status (${history.length})`}
          </button>
        </div>
      )}

      {showRequestConfirmation && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-2xl border p-3 text-xs font-semibold ${
            requestRoutingStatus === "routed"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
              : "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
          }`}
        >
          {requestRoutingStatus === "routed"
            ? <CheckCircle2 className="size-4 shrink-0" />
            : <AlertTriangle className="size-4 shrink-0" />}
          <span>
            {requestRoutingStatus === "routed"
              ? (language === "es"
                ? "Solicitud enviada. Nuestro equipo se comunicará contigo pronto."
                : "Request sent. Our team will be in touch shortly.")
              : (language === "es"
                ? "La solicitud está guardada, pero no se pudo enviar la notificación. Contacta al soporte."
                : "Request saved, but the notification could not be sent. Please contact support.")}
          </span>
        </div>
      )}

      {activeTab === "new" ? (
        <div className="space-y-4">
          {/* Role-Specific Header Banner */}
          {role === "boss" ? (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 space-y-2.5 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-900 dark:text-amber-300 text-xs flex items-center gap-1.5">
                  <ShieldCheck className="size-4 text-amber-600 shrink-0" /> Executive COI Management Console
                </span>
                <Badge variant="outline" className="text-[9.5px] font-bold border-amber-500/40 text-amber-700 bg-amber-500/20">
                  Boss / Office Mode
                </Badge>
              </div>
              
              {/* Boss Jobsite Selector Dropdown */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-foreground flex items-center justify-between">
                  <span>Select Target Project / Jobsite:</span>
                  <span className="text-[10px] font-mono text-amber-700 dark:text-amber-400">All Company Sites</span>
                </label>
                <select
                  value={activeJob.id}
                  onChange={(e) => setActiveJobId(e.target.value)}
                  className="w-full text-xs font-semibold h-9.5 rounded-xl border border-amber-500/40 bg-background px-3 text-foreground focus:outline-none focus:ring-2 focus:ring-primary truncate"
                >
                  {jobsites.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.name} (#{j.jobNumber || "SITE"})
                    </option>
                  ))}
                </select>
              </div>

              <div className="text-[10.5px] text-muted-foreground pt-1.5 border-t border-amber-500/20 flex items-center justify-between">
                <span>Authorized Officer: <span className="font-semibold text-foreground">{companyName} Management</span></span>
                <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 font-bold">✓ Direct Underwriter Link</span>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-3.5 text-xs space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <span className="font-bold text-foreground flex items-start gap-1.5 leading-snug">
                  <Building className="size-4 text-primary shrink-0 mt-0.5" />
                  <span className="line-clamp-2">{activeJob.name}</span>
                </span>
                <span className="font-mono text-[10px] text-muted-foreground shrink-0 bg-background/60 px-1.5 py-0.5 rounded border border-border/40">
                  Job #{activeJob.jobNumber}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                <MapPin className="size-3.5 text-muted-foreground shrink-0" />
                <span className="line-clamp-1">{activeJob.address}, {activeJob.cityStateZip}</span>
              </p>
              <p className="text-[10.5px] text-muted-foreground pt-1.5 border-t border-border/40">
                Certified Lead / Requester: <span className="font-semibold text-foreground">{foremanName} (Field Foreman)</span>
              </p>
            </div>
          )}

          {/* Urgency Selector */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-foreground">{language === "es" ? "Prioridad de Respuesta" : "Turnaround Priority"}</label>
            <div className="grid grid-cols-2 gap-2">
              <div
                onClick={() => setUrgency("normal")}
                className={`p-3 rounded-2xl border text-xs cursor-pointer transition-all flex items-start gap-2.5 ${
                  urgency === "normal"
                    ? "border-primary bg-primary/10 font-bold text-foreground shadow-xs"
                    : "border-border bg-card text-muted-foreground hover:bg-muted/20"
                }`}
              >
                <Clock className="size-4 text-primary shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="leading-snug">{language === "es" ? "Solicitud Estándar" : "Standard Request"}</div>
                  <div className="text-[10px] font-normal opacity-70 mt-0.5">
                    {language === "es" ? "Plazo objetivo: dentro de 24 horas" : "Target turnaround within 24 hours"}
                  </div>
                </div>
              </div>

              <div
                onClick={() => setUrgency("crew_stopped")}
                className={`p-3 rounded-2xl border text-xs cursor-pointer transition-all flex items-start gap-2.5 ${
                  urgency === "crew_stopped"
                    ? "border-red-500 bg-red-500/10 font-bold text-red-700 dark:text-red-400 shadow-xs"
                    : "border-border bg-card text-muted-foreground hover:bg-muted/20"
                }`}
              >
                <AlertTriangle className="size-4 text-red-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="leading-snug">{language === "es" ? "Cuadrilla Detenida en Obra" : "Crew Stopped on Site"}</div>
                  <div className="text-[10px] font-normal opacity-70 mt-0.5">{language === "es" ? "Revisión prioritaria solicitada" : "Priority review requested"}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Certificate Holder Box */}
          <div className="rounded-2xl border border-border bg-card p-3.5 sm:p-4 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-border/60">
              <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <FileCheck2 className="size-4 text-primary shrink-0" /> {language === "es" ? "Detalles del Titular del Certificado" : "Certificate Holder Details"}
              </span>
              <InvisibleAIPill label="Contract Extracted" confidence="100%" />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">
                {language === "es" ? "Nombre Legal del Cliente / Contratista General *" : "Client / General Contractor Legal Name *"}
              </label>
              <Input
                value={holderName}
                maxLength={120}
                aria-invalid={showHolderNameError}
                onChange={(e) => {
                  setHolderName(e.target.value)
                  if (!holderNameTouched) setHolderNameTouched(true)
                }}
                onBlur={() => setHolderNameTouched(true)}
                placeholder="e.g. Hensel Phelps Construction"
                className={`text-xs h-10 rounded-xl ${showHolderNameError ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
              />
              {showHolderNameError && (
                <p role="alert" className="text-[11px] font-medium text-destructive px-0.5">
                  {holderNameValidation}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                <MapPin className="size-3 text-muted-foreground shrink-0" /> {language === "es" ? "Dirección Postal Oficial del Titular" : "Holder Official Mailing Address"}
              </label>
              <Input
                value={holderAddress}
                maxLength={200}
                onChange={(e) => setHolderAddress(e.target.value)}
                placeholder="Mailing Address, City, State, Zip"
                className="text-xs h-10 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  {language === "es" ? "Persona de Atención" : "Attention Person"}
                </label>
                <Input
                  value={holderContactName}
                  maxLength={80}
                  aria-invalid={showHolderContactNameError}
                  aria-describedby={showHolderContactNameError ? "holder-contact-name-error" : undefined}
                  onChange={(e) => {
                    setHolderContactName(e.target.value)
                    if (!holderContactNameTouched) setHolderContactNameTouched(true)
                  }}
                  onBlur={() => setHolderContactNameTouched(true)}
                  placeholder="e.g. James Thornton"
                  className={`text-xs h-10 rounded-xl ${showHolderContactNameError ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
                />
                {showHolderContactNameError && (
                  <p
                    id="holder-contact-name-error"
                    role="alert"
                    className="text-[11px] font-medium text-destructive px-0.5"
                  >
                    {holderContactNameValidation}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-foreground flex items-center gap-1">
                  <Mail className="size-3 text-primary shrink-0" /> {language === "es" ? "Correo Solicitado de Entrega *" : "Requested Certificate Delivery Email *"}
                </label>
                <Input
                  type="email"
                  value={deliveryEmail}
                  onChange={(e) => setDeliveryEmail(e.target.value)}
                  placeholder="jthornton@henselphelps.com"
                  className="text-xs h-10 rounded-xl font-mono"
                />
                <p className="text-[10px] text-muted-foreground">
                  Recorded for service review only; no email is sent to this address.
                </p>
              </div>
            </div>

            {/* CC List */}
            <div className="space-y-1.5 pt-1">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                <Users className="size-3 text-muted-foreground shrink-0" /> Requested CC Recipients
              </label>
              <p className="text-[10px] text-muted-foreground">
                Stored as request details only; no email is sent to these recipients.
              </p>
              <div className="flex gap-2">
                <Input
                  type="email"
                  placeholder="Add superintendent or PM email..."
                  value={newCcEmail}
                  onChange={(e) => setNewCcEmail(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      handleAddCc()
                    }
                  }}
                  className="text-xs h-9 rounded-xl flex-1 font-mono"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddCc}
                  className="h-9 px-3 text-xs gap-1 rounded-xl shrink-0 font-semibold"
                >
                  <Plus className="size-3.5" /> Add
                </Button>
              </div>

              {ccList.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {ccList.map((email) => (
                    <span
                      key={email}
                      className="inline-flex items-center gap-1.5 text-[11px] bg-muted/80 text-foreground px-2.5 py-1 rounded-lg font-mono border border-border/60 max-w-full"
                    >
                      <span className="truncate max-w-[200px]">{email}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveCc(email)}
                        className="text-muted-foreground hover:text-red-500 cursor-pointer text-sm font-bold leading-none p-0.5"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Coverage & Endorsements */}
          <div className="rounded-2xl border border-border bg-card p-3.5 sm:p-4 space-y-3 shadow-2xs">
            <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
              <ShieldCheck className="size-4 text-primary shrink-0" /> Policy Limits & Endorsement Wording
            </span>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="flex items-start gap-2.5 cursor-pointer p-2.5 rounded-xl border border-border/60 bg-muted/15 hover:bg-muted/30 transition-colors">
                <input
                  type="checkbox"
                  checked={gl}
                  onChange={(e) => setGl(e.target.checked)}
                  className="rounded size-4 text-primary accent-primary mt-0.5 cursor-pointer shrink-0"
                />
                <div className="min-w-0">
                  <div className="font-bold leading-snug">General Liability</div>
                  <div className="text-[10px] text-muted-foreground mt-0.5 font-mono">$1M Occ / $2M Agg</div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer p-2.5 rounded-xl border border-border/60 bg-muted/15 hover:bg-muted/30 transition-colors">
                <input
                  type="checkbox"
                  checked={auto}
                  onChange={(e) => setAuto(e.target.checked)}
                  className="rounded size-4 text-primary accent-primary mt-0.5 cursor-pointer shrink-0"
                />
                <div className="min-w-0">
                  <div className="font-bold leading-snug">Automobile Liability</div>
                  <div className="text-[10px] text-muted-foreground mt-0.5 font-mono">$1M CSL Any Auto</div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer p-2.5 rounded-xl border border-border/60 bg-muted/15 hover:bg-muted/30 transition-colors">
                <input
                  type="checkbox"
                  checked={umbrella}
                  onChange={(e) => setUmbrella(e.target.checked)}
                  className="rounded size-4 text-primary accent-primary mt-0.5 cursor-pointer shrink-0"
                />
                <div className="min-w-0">
                  <div className="font-bold leading-snug">Umbrella / Excess</div>
                  <div className="text-[10px] text-muted-foreground mt-0.5 font-mono">$5,000,000 Limit</div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer p-2.5 rounded-xl border border-border/60 bg-muted/15 hover:bg-muted/30 transition-colors">
                <input
                  type="checkbox"
                  checked={wc}
                  onChange={(e) => setWc(e.target.checked)}
                  className="rounded size-4 text-primary accent-primary mt-0.5 cursor-pointer shrink-0"
                />
                <div className="min-w-0">
                  <div className="font-bold leading-snug">Workers' Comp</div>
                  <div className="text-[10px] text-muted-foreground mt-0.5 font-mono">$1M Statutory EL</div>
                </div>
              </label>
            </div>

            {/* Endorsement Toggles */}
            <div className="pt-2.5 border-t border-border/60 space-y-2 text-xs">
              <span className="font-semibold text-muted-foreground block text-[11px]">
                Required Endorsement Clauses:
              </span>
              <div className="flex flex-col gap-2">
                <label className="flex items-start gap-2.5 cursor-pointer hover:opacity-90">
                  <input
                    type="checkbox"
                    checked={additionalInsured}
                    onChange={(e) => setAdditionalInsured(e.target.checked)}
                    className="rounded size-4 text-primary accent-primary mt-0.5 cursor-pointer shrink-0"
                  />
                  <span className="leading-tight text-foreground text-[11.5px]">Additional Insured (CG 20 10 / CG 20 37) in favor of Holder</span>
                </label>
                <label className="flex items-start gap-2.5 cursor-pointer hover:opacity-90">
                  <input
                    type="checkbox"
                    checked={waiverSubrogation}
                    onChange={(e) => setWaiverSubrogation(e.target.checked)}
                    className="rounded size-4 text-primary accent-primary mt-0.5 cursor-pointer shrink-0"
                  />
                  <span className="leading-tight text-foreground text-[11.5px]">Waiver of Subrogation applies where required by written contract</span>
                </label>
                <label className="flex items-start gap-2.5 cursor-pointer hover:opacity-90">
                  <input
                    type="checkbox"
                    checked={primaryNonContributory}
                    onChange={(e) => setPrimaryNonContributory(e.target.checked)}
                    className="rounded size-4 text-primary accent-primary mt-0.5 cursor-pointer shrink-0"
                  />
                  <span className="leading-tight text-foreground text-[11.5px]">Coverage is Primary and Non-Contributory</span>
                </label>
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                <label>{language === "es" ? "Texto Especial de Contrato o Instrucciones" : "Special Contract Wording or Instructions"}</label>
                <span className="text-[10px] text-muted-foreground font-mono">{specialWording.length}/600</span>
              </div>
              <Textarea
                value={specialWording}
                maxLength={600}
                onChange={(e) => setSpecialWording(e.target.value)}
                placeholder="e.g. Mention specific job number and contract phase in Description box..."
                className="text-xs rounded-xl min-h-[72px] resize-none"
              />
            </div>
          </div>

          {/* Submit Action */}
          <div className="space-y-2 pt-1 pb-4">
            <div className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-[11px]">
              <div className="font-bold text-foreground">COI requests go to the configured service inbox</div>
              <p className="text-muted-foreground mt-0.5">
                Only this inbox receives an email. Certificate holder and CC addresses are not emailed.
              </p>
            </div>
            <Button
              type="button"
              onClick={handleSubmitCOI}
              disabled={isSubmitting || !holderName.trim() || Boolean(holderNameValidation) || !deliveryEmail.trim()}
              className="w-full h-12 text-sm font-black bg-primary hover:bg-primary/90 text-primary-foreground shadow-md gap-2 rounded-2xl active:scale-98 transition-all cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>{language === "es" ? "Enviando al Buzón de Servicio..." : "Routing to Service Inbox..."}</span>
                </>
              ) : (
                <>
                  <Send className="size-4" />
                  <span>{language === "es" ? "Enviar Solicitud al Buzón de Servicio" : "Route Request to Service Inbox"}</span>
                </>
              )}
            </Button>

            <div className="p-3 rounded-2xl bg-muted/40 border border-border/60 text-xs flex items-center justify-between text-muted-foreground gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-medium leading-snug">
                <Zap className="size-3.5 text-primary shrink-0" />
                {language === "es"
                  ? "Esta es una solicitud para revisión. El equipo dará seguimiento sobre la emisión y entrega."
                  : "This is a request for review. The team will follow up about certificate issuance and delivery."}
              </span>
              <span className="text-[10px] font-mono font-bold text-foreground shrink-0 whitespace-nowrap">
                {language === "es" ? "SOLO SOLICITUD" : "REQUEST ONLY"}
              </span>
            </div>
          </div>
        </div>
      ) : (
        /* History & Issued Certificates */
        <div className="space-y-3">
          {/* Boss Top Summary Metrics */}
          {role === "boss" && (
            <div className="grid grid-cols-3 gap-2">
              <div className="p-2.5 rounded-2xl border border-border/80 bg-card text-center shadow-2xs">
                <div className="text-[10px] font-bold text-muted-foreground">TOTAL REQUESTS</div>
                <div className="text-lg font-black text-foreground mt-0.5">{history.length}</div>
              </div>
              <div className="p-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-center shadow-2xs">
                <div className="text-[10px] font-bold text-amber-800 dark:text-amber-300">IN QUEUE</div>
                <div className="text-lg font-black text-amber-700 dark:text-amber-400 mt-0.5">
                  {history.filter((r) => r.status !== "issued").length}
                </div>
              </div>
              <div className="p-2.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-center shadow-2xs">
                <div className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300">ACTIVE ACORD 25</div>
                <div className="text-lg font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {history.filter((r) => r.status === "issued").length}
                </div>
              </div>
            </div>
          )}

          {isLoadingHistory ? (
            <div className="p-8 text-center space-y-2">
              <Loader2 className="size-6 animate-spin mx-auto text-primary" />
              <p className="text-xs text-muted-foreground">Loading company certificates...</p>
            </div>
          ) : history.length === 0 ? (
            <div className="p-8 text-center space-y-2 border border-dashed rounded-3xl border-border">
              <FileText className="size-8 mx-auto text-muted-foreground opacity-50" />
              <p className="text-xs font-bold text-foreground">{language === "es" ? "Sin Solicitudes COI Registradas" : "No COI Requests Recorded Yet"}</p>
              <p className="text-[11px] text-muted-foreground">
                {language === "es"
                  ? 'Toca "Enviar Solicitud" arriba para pedir un certificado ACORD 25 para esta obra.'
                  : 'Tap "New Outgoing Request" above to request an ACORD 25 certificate for this jobsite.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {history.map((req) => (
                <div
                  key={req.id}
                  className="p-4 rounded-3xl border border-border/70 bg-card space-y-3 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span className="text-[10px] font-mono font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded">
                          ACORD 25
                        </span>
                        {req.urgency === "crew_stopped" && (
                          <span className="text-[9.5px] font-bold text-red-600 bg-red-500/10 px-1.5 py-0.5 rounded">
                            🚨 Crew Stopped
                          </span>
                        )}
                      </div>
                      <h4 className="text-xs font-bold text-foreground leading-snug">
                        {req.holderName}
                      </h4>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {req.holderAddress}
                      </p>
                    </div>

                    {req.status === "issued" ? (
                      <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-500/15 border border-emerald-500/35 px-2 py-0.5 rounded-md font-mono flex items-center gap-1 shrink-0">
                        <CheckCircle2 className="size-3" />
                        Issued & Active
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-500/15 border border-amber-500/35 px-2 py-0.5 rounded-md font-mono flex items-center gap-1 shrink-0">
                        <Clock className="size-3" />
                        Underwriter Queue
                      </span>
                    )}
                  </div>

                  <div className="text-[11px] text-muted-foreground space-y-0.5 border-t border-border/40 pt-2">
                    <div>
                      Requested holder email (not emailed): <span className="font-semibold text-foreground font-mono">{req.holderEmail}</span>
                    </div>
                    {req.ccEmails?.length > 0 && (
                      <div>
                        Requested CC (not emailed): <span className="font-mono">{req.ccEmails.join(", ")}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/40">
                    <span className="text-[10.5px] text-muted-foreground">
                      Requested by: {req.requestedByName}
                    </span>
                    {req.status === "issued" ? (
                      <Button
                        size="sm"
                        onClick={() => downloadAcord25Pdf(req)}
                        className="h-8 rounded-xl bg-primary text-white text-xs font-bold gap-1.5 cursor-pointer shadow-xs"
                      >
                        <FileText className="size-3.5" />
                        Download ACORD 25 PDF
                      </Button>
                    ) : (
                      <Badge variant="outline" className="text-[10px] text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/30">
                        Awaiting Underwriter
                      </Badge>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

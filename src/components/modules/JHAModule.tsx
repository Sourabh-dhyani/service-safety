import * as React from "react"
import { useApp } from "@/context/AppContext"
import { jhaTemplateService, type DynamicJHATemplate } from "@/services/jhaTemplateService"
import { supabase, isSupabaseConfigured } from "@/lib/supabase"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { validateDescriptiveText } from "@/lib/utils"
import { SignaturePad } from "@/components/common/SignaturePad"
import { InvisibleAIPill } from "@/components/common/InvisibleAIPill"
import { downloadJhaPdf, getJhaPdfDataUri } from "@/lib/jhaPdfGenerator"
import type { SubmissionRecord } from "@/types"
import {
  ArrowLeft,
  ArrowRight,
  FileCheck2,
  Sparkles,
  Shield,
  CheckCircle2,
  Users,
  Send,
  Save,
  CheckSquare,
  Square,
  Plus,
  Trash2,
  ClipboardList,
  QrCode,
  Download,
  Eye,
  FileDown,
  Building,
  UserCheck,
  Check,
  Clock,
  HardHat,
  AlertTriangle,
  ChevronRight,
  ShieldCheck,
} from "lucide-react"

export function JHAModule() {
  const {
    closeModule,
    activeJob,
    crew,
    activeCrewIds,
    toggleWorkerActive,
    repeatLastCrew,
    bossEmail,
    foremanName,
    companyName,
    role,
    submissions,
    updateSubmission,
    addSubmission,
    showToast,
    language,
    t,
  } = useApp()
  const isEs = language === "es"

  // Tab State: Boss defaults to "monitor", Foreman defaults to "new"
  const [activeTab, setActiveTab] = React.useState<"new" | "monitor" | "my_reports">(
    role === "boss" ? "monitor" : "new"
  )

  // Dynamic Super Admin Controlled Templates State
  const [dynamicTemplates, setDynamicTemplates] = React.useState<DynamicJHATemplate[]>([])
  const [isLoadingTemplates, setIsLoadingTemplates] = React.useState(true)
  const [selectedTemplateId, setSelectedTemplateId] = React.useState("")

  const currentTemplate =
    dynamicTemplates.find((t) => t.id === selectedTemplateId) ||
    dynamicTemplates[0] ||
    null

  const [activityName, setActivityName] = React.useState("")
  const [hazards, setHazards] = React.useState<string[]>([])
  const [ppeList, setPpeList] = React.useState<string[]>([])
  const [controls, setControls] = React.useState<string[]>([])
  const [newHazard, setNewHazard] = React.useState("")
  const [hazardError, setHazardError] = React.useState("")
  const [newControl, setNewControl] = React.useState("")
  const [controlError, setControlError] = React.useState("")
  const [signatureData, setSignatureData] = React.useState("")
  const [showQRModal, setShowQRModal] = React.useState(false)
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [currentStep, setCurrentStep] = React.useState<1 | 2 | 3>(1)

  // Load dynamic templates from Supabase
  const loadTemplates = React.useCallback(async () => {
    setIsLoadingTemplates(true)
    try {
      const list = await jhaTemplateService.fetchActive()
      setDynamicTemplates(list)
      if (list.length > 0) {
        setSelectedTemplateId((prev) => {
          const found = list.find((t) => t.id === prev)
          const chosen = found || list[0]
          setActivityName(chosen.activity)
          setHazards([...chosen.hazards])
          setPpeList([...chosen.requiredPPE])
          setControls([...chosen.controlMeasures])
          return chosen.id
        })
      }
    } catch (err) {
      console.error("[JHAModule] Failed to load dynamic templates:", err)
    } finally {
      setIsLoadingTemplates(false)
    }
  }, [])

  React.useEffect(() => {
    loadTemplates()

    if (!isSupabaseConfigured) return

    // Realtime listener for Super Admin template edits & additions
    const channel = supabase
      .channel("realtime_mobile_jha_templates")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "submissions",
          filter: "module_type=eq.jha_template",
        },
        () => {
          loadTemplates()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [loadTemplates])

  // Boss Monitor States
  const [bossFilter, setBossFilter] = React.useState<"all" | "pending" | "approved">("all")
  const [approvingId, setApprovingId] = React.useState<string | null>(null)
  const [bossNotesInput, setBossNotesInput] = React.useState("")
  const [isProcessingBossApproval, setIsProcessingBossApproval] = React.useState(false)

  // Handle template selection
  const handleSelectTemplate = (tpl: DynamicJHATemplate) => {
    setSelectedTemplateId(tpl.id)
    setActivityName(tpl.activity)
    setHazards([...tpl.hazards])
    setPpeList([...tpl.requiredPPE])
    setControls([...tpl.controlMeasures])
    setHazardError("")
    setControlError("")
  }

  /** Validate length and case-insensitive uniqueness before appending a custom JHA entry. */
  const addUniqueEntry = ({
    rawValue,
    items,
    setItems,
    setInput,
    setError,
    label,
  }: {
    rawValue: string
    items: string[]
    setItems: React.Dispatch<React.SetStateAction<string[]>>
    setInput: React.Dispatch<React.SetStateAction<string>>
    setError: React.Dispatch<React.SetStateAction<string>>
    label: string
  }) => {
    const trimmed = rawValue.trim()
    if (!trimmed) return

    const textErr = validateDescriptiveText(
      trimmed,
      label,
      language === "es" ? "es" : "en",
      2,
      true
    )
    if (textErr) {
      setError(textErr)
      showToast(`Invalid ${label}`, textErr, "warning")
      return
    }

    if (trimmed.length > 160) {
      const msg = `Please keep ${label.toLowerCase()} description under 160 characters.`
      setError(msg)
      showToast(`${label} Description Too Long`, msg, "warning")
      return
    }

    const isDuplicate = items.some((item) => item.trim().toLowerCase() === trimmed.toLowerCase())
    if (isDuplicate) {
      const msg = `"${trimmed}" is already in the ${label.toLowerCase()} list.`
      setError(msg)
      showToast(`Duplicate ${label}`, msg, "warning")
      return
    }

    setError("")
    setItems((prev) => [...prev, trimmed])
    setInput("")
  }

  const handleAddHazard = () => {
    addUniqueEntry({
      rawValue: newHazard,
      items: hazards,
      setItems: setHazards,
      setInput: setNewHazard,
      setError: setHazardError,
      label: "Hazard",
    })
  }

  const handleAddControl = () => {
    addUniqueEntry({
      rawValue: newControl,
      items: controls,
      setItems: setControls,
      setInput: setNewControl,
      setError: setControlError,
      label: "Control",
    })
  }

  const attendingCrew = crew.filter((w) => activeCrewIds.includes(w.id))

  // Generate / Export PDF directly from active form
  const handleDownloadActivePdf = () => {
    if (attendingCrew.length === 0) {
      showToast("Crew Selection Required", "Please mark at least 1 attending worker to generate the JHA roster PDF.", "warning")
      return
    }

    if (!signatureData) {
      showToast("Foreman Signature Required", "Please sign the signature pad in Step 3B before exporting the formal signed JHA PDF.", "warning")
      return
    }

    try {
      downloadJhaPdf({
        activityName,
        trade: currentTemplate?.trade || "General Construction",
        jobSiteName: activeJob?.name,
        jobNumber: activeJob?.jobNumber,
        date: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
        foremanName: foremanName || "Field Foreman",
        companyName: companyName || "Titan Construction & Safety",
        hazards,
        ppeList,
        controlMeasures: controls,
        acknowledgedCrew: attendingCrew.map((c) => c.name),
        signatureUri: signatureData || undefined,
      })
      showToast("PDF Generated", "Formal signed JHA Pre-Task Plan downloaded and opened.", "success")
    } catch (err: any) {
      console.error("[JHAModule] PDF error:", err)
      showToast("PDF Export Failed", err?.message || "Could not generate PDF.", "error")
    }
  }

  // Submit and archive JHA to Supabase
  const handleSubmit = async () => {
    if (hazards.length === 0) {
      showToast("Hazards Required", "At least 1 identified activity hazard must be documented in the JHA plan.", "warning")
      setCurrentStep(2)
      return
    }

    if (controls.length === 0) {
      showToast("Controls Required", "At least 1 mandatory engineering or work practice control must be documented.", "warning")
      setCurrentStep(2)
      return
    }

    if (attendingCrew.length === 0) {
      showToast("Crew Required", "Please acknowledge at least 1 crew member on-site.", "warning")
      return
    }

    if (!signatureData) {
      showToast("Signature Required", "Please provide a digital signature before submitting the JHA.", "error")
      return
    }

    setIsSubmitting(true)
    try {
      await addSubmission({
        moduleType: "jha",
        title: `JHA Pre-Task Plan: ${activityName} - ${activeJob.name}`,
        data: {
          activityName,
          trade: currentTemplate?.trade || "General Construction",
          hazards,
          ppeList,
          controlMeasures: controls,
          acknowledgedCrew: attendingCrew.map((c) => c.name),
          crewSize: attendingCrew.length,
          keyControls: controls.slice(0, 2).join("; "),
          date: new Date().toISOString().split("T")[0],
          foremanName: foremanName || "Field Foreman",
          companyName: companyName || "Titan Construction & Safety",
          bossApproval: false,
          pdfGenerated: true,
        },
        recipients: [bossEmail, "safety@titanconcrete-ca.com"].filter(Boolean),
        signatureUri: signatureData,
      })

      showToast(
        "JHA Plan Dispatched & Archived",
        `Pre-Task Safety Plan signed, emailed to GC/Boss, and archived with ${attendingCrew.length} crew members acknowledged.`,
        "success"
      )

      // Switch to history or monitor tab
      setCurrentStep(1)
      setActiveTab(role === "boss" ? "monitor" : "my_reports")
    } catch (err: any) {
      console.error("[JHAModule] Submit error:", err)
      showToast("Submission Error", err?.message || "Failed to submit JHA plan.", "error")
    } finally {
      setIsSubmitting(false)
    }
  }

  // All JHA Submissions
  const allJhaSubmissions = React.useMemo(() => {
    return submissions.filter((s) => s.moduleType === "jha")
  }, [submissions])

  // Filtered for Boss Monitor
  const filteredBossJhas = React.useMemo(() => {
    return allJhaSubmissions.filter((sub) => {
      const isApproved = Boolean(sub.data?.bossApproval)
      if (bossFilter === "pending") return !isApproved
      if (bossFilter === "approved") return isApproved
      return true
    })
  }, [allJhaSubmissions, bossFilter])

  // Boss Sign-Off Handler
  const handleBossSignOff = async (sub: SubmissionRecord) => {
    setIsProcessingBossApproval(true)
    try {
      await updateSubmission(sub.id, {
        data: {
          ...(sub.data || {}),
          bossApproval: true,
          bossApprovedAt: new Date().toISOString(),
          bossApprovedBy: bossEmail || "Project Superintendent",
          bossNotes: bossNotesInput.trim() || "Cal/OSHA pre-task controls approved on-site by Superintendent.",
        },
      })
      showToast("JHA Approved by Boss", "Superintendent compliance sign-off certified.", "success")
      setApprovingId(null)
      setBossNotesInput("")
    } catch (err: any) {
      console.error("[JHAModule] Boss approval error:", err)
      showToast("Approval Failed", err?.message || "Could not sign off on JHA.", "error")
    } finally {
      setIsProcessingBossApproval(false)
    }
  }

  // Download PDF from an existing submission record
  const handleDownloadSavedPdf = (sub: SubmissionRecord) => {
    try {
      const subData = sub.data || {}
      downloadJhaPdf({
        id: sub.id,
        activityName: subData.activityName || sub.title.replace(/^JHA Pre-Task Plan:\s*/, ""),
        trade: subData.trade || "Specialty Trade & Structural",
        jobSiteName: sub.jobSiteName || activeJob?.name,
        jobNumber: activeJob?.jobNumber,
        date: sub.createdAt || subData.date || sub.timestamp,
        foremanName: sub.foremanName || subData.foremanName || "Field Foreman",
        companyName: sub.companyName || subData.companyName || "Titan Construction & Safety",
        hazards: Array.isArray(subData.hazards) ? subData.hazards : currentTemplate.hazards,
        ppeList: Array.isArray(subData.ppeList) ? subData.ppeList : currentTemplate.requiredPPE,
        controlMeasures: Array.isArray(subData.controlMeasures) ? subData.controlMeasures : currentTemplate.controlMeasures,
        acknowledgedCrew: Array.isArray(subData.acknowledgedCrew) ? subData.acknowledgedCrew : [],
        signatureUri: sub.signatureUri || subData.signatureUri,
        bossNotes: subData.bossNotes,
        bossApprovedAt: subData.bossApprovedAt,
        bossApprovedBy: subData.bossApprovedBy,
      })
      showToast("Official JHA PDF Downloaded", "Opening signed Cal/OSHA document in new tab.", "success")
    } catch (err: any) {
      console.error("[JHAModule] Download error:", err)
      showToast("Download Error", "Could not export PDF.", "error")
    }
  }

  return (
    <div className="px-4 py-4 space-y-4 animate-in fade-in duration-200 w-full max-w-full overflow-hidden pb-12">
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

        {/* Role Badge Indicator */}
        <Badge
          variant="outline"
          className={`text-[10px] font-bold uppercase tracking-wider ${
            role === "boss"
              ? "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30"
              : "bg-primary/10 text-primary border-primary/30"
          }`}
        >
          {role === "boss" ? (isEs ? "Modo Superintendente / Jefe" : "Superintendent / Boss Mode") : (isEs ? "Modo Capataz" : "Foreman Mode")}
        </Badge>
      </div>

      {/* Screen Title Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary/15 via-primary/5 to-card p-4 text-foreground shadow-2xs border border-primary/25 space-y-2">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-2xl bg-primary/15 text-primary shrink-0 mt-0.5">
            <ClipboardList className="size-5" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-black text-foreground tracking-tight leading-snug">
                {language === "es" ? "Plan JHA / Tareas Previas" : "JHA / Pre-Task Safety Plan"}
              </h2>
              <Badge variant="outline" className="text-[9.5px] text-primary border-primary/30 bg-primary/5 shrink-0 font-bold">
                OSHA 1926.21
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground font-medium leading-relaxed">
              {language === "es"
                ? "Análisis de riesgos por actividad, mitigación de peligros y firma obligatoria del equipo."
                : "Activity Hazard Analysis (AHA), trade step sequences, mandatory PPE, and signed PDF generation."}
            </p>
          </div>
        </div>
      </div>

      {/* Multi-Role Tab Switcher */}
      <div className="flex items-center justify-between gap-1 p-1 rounded-2xl bg-muted/60 border border-border/60 text-xs">
        {role === "boss" ? (
          <>
            <button
              onClick={() => setActiveTab("monitor")}
              className={`flex-1 py-2 rounded-xl text-center font-bold transition-all cursor-pointer ${
                activeTab === "monitor"
                  ? "bg-background text-foreground shadow-xs ring-1 ring-border/50"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {isEs ? `Monitor del Jefe (${allJhaSubmissions.length})` : `Boss Monitor (${allJhaSubmissions.length})`}
            </button>
            <button
              onClick={() => setActiveTab("new")}
              className={`flex-1 py-2 rounded-xl text-center font-bold transition-all cursor-pointer ${
                activeTab === "new"
                  ? "bg-background text-foreground shadow-xs ring-1 ring-border/50"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {isEs ? "Crear Nuevo JHA" : "Create New JHA"}
            </button>
          </>
        ) : (
          <>
            <button
              onClick={() => setActiveTab("new")}
              className={`flex-1 py-2 rounded-xl text-center font-bold transition-all cursor-pointer ${
                activeTab === "new"
                  ? "bg-background text-foreground shadow-xs ring-1 ring-border/50"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {isEs ? "Nuevo Plan JHA" : "New JHA Plan"}
            </button>
            <button
              onClick={() => setActiveTab("my_reports")}
              className={`flex-1 py-2 rounded-xl text-center font-bold transition-all cursor-pointer ${
                activeTab === "my_reports"
                  ? "bg-background text-foreground shadow-xs ring-1 ring-border/50"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {isEs ? `Archivo JHA (${allJhaSubmissions.length})` : `Signed JHA Archive (${allJhaSubmissions.length})`}
            </button>
          </>
        )}
      </div>

      {/* ========================================================= */}
      {/* TAB 1: NEW JHA PLAN FORM (Foreman & Boss Creation)        */}
      {/* ========================================================= */}
      {activeTab === "new" && (
        <div className="space-y-3.5">
          {/* 3-Step Wizard Navigation Stepper */}
          <div className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl bg-muted/60 border border-border/60">
            <button
              type="button"
              onClick={() => setCurrentStep(1)}
              className={`flex items-center justify-center gap-1.5 py-2 px-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                currentStep === 1
                  ? "bg-primary text-white shadow-xs"
                  : currentStep > 1
                  ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <span
                className={`flex size-4.5 items-center justify-center rounded-full text-[10px] font-black shrink-0 ${
                  currentStep === 1
                    ? "bg-white text-primary"
                    : currentStep > 1
                    ? "bg-emerald-600 text-white"
                    : "bg-muted-foreground/30 text-foreground"
                }`}
              >
                {currentStep > 1 ? "✓" : "1"}
              </span>
              <span className="truncate">{isEs ? "1. Plantilla" : "1. Template"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (selectedTemplateId) setCurrentStep(2)
              }}
              disabled={!selectedTemplateId}
              className={`flex items-center justify-center gap-1.5 py-2 px-1 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                currentStep === 2
                  ? "bg-primary text-white shadow-xs"
                  : currentStep > 2
                  ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <span
                className={`flex size-4.5 items-center justify-center rounded-full text-[10px] font-black shrink-0 ${
                  currentStep === 2
                    ? "bg-white text-primary"
                    : currentStep > 2
                    ? "bg-emerald-600 text-white"
                    : "bg-muted-foreground/30 text-foreground"
                }`}
              >
                {currentStep > 2 ? "✓" : "2"}
              </span>
              <span className="truncate">{isEs ? "2. Instrucciones" : "2. Instructions"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (selectedTemplateId) setCurrentStep(3)
              }}
              disabled={!selectedTemplateId}
              className={`flex items-center justify-center gap-1.5 py-2 px-1 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                currentStep === 3
                  ? "bg-primary text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <span
                className={`flex size-4.5 items-center justify-center rounded-full text-[10px] font-black shrink-0 ${
                  currentStep === 3
                    ? "bg-white text-primary"
                    : "bg-muted-foreground/30 text-foreground"
                }`}
              >
                3
              </span>
              <span className="truncate">{isEs ? "3. Equipo y Firma" : "3. Crew & Sign"}</span>
            </button>
          </div>

          {/* ========================================================= */}
          {/* STEP 1: CHOOSE TEMPLATE                                  */}
          {/* ========================================================= */}
          {currentStep === 1 && (
            <div className="space-y-3.5">
              <Card className="shadow-xs border-border/80 rounded-3xl">
                <CardHeader className="pb-2.5">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                      <span className="flex size-5 items-center justify-center rounded-full bg-primary text-white text-[10px] font-black">
                        1
                      </span>
                      <span>{isEs ? "Elegir Plantilla de Oficio" : "Choose Trade Scope Template"}</span>
                    </CardTitle>
                    <Badge variant="outline" className="text-[10px] bg-primary/5 text-primary border-primary/20 font-bold">
                      {isLoadingTemplates ? (isEs ? "Cargando..." : "Loading...") : `${dynamicTemplates.length} ${isEs ? "Disponibles" : "Available"}`}
                    </Badge>
                  </div>
                  <CardDescription className="text-xs text-muted-foreground">
                    {isEs ? "Selecciona una plantilla de oficio administrada por el Administrador:" : "Select a trade scope template managed by Super Admin:"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 pt-0">
                  {isLoadingTemplates ? (
                    <div className="p-6 text-center text-xs text-muted-foreground animate-pulse">
                      {isEs ? "Cargando plantillas JHA activas..." : "Loading active JHA templates from safety library..."}
                    </div>
                  ) : dynamicTemplates.length === 0 ? (
                    <div className="p-4 text-center text-xs text-muted-foreground bg-muted/20 rounded-2xl border border-dashed">
                      {isEs ? "No se encontraron plantillas activas. Verifica tu red o contacta al Admin." : "No active templates found. Check network or contact Admin."}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {dynamicTemplates.map((tpl) => {
                        const isSelected = selectedTemplateId === tpl.id
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => handleSelectTemplate(tpl)}
                            className={`w-full p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col gap-2 active:scale-[0.99] ${
                              isSelected
                                ? "border-primary bg-gradient-to-br from-primary/15 via-primary/5 to-card shadow-xs ring-2 ring-primary/25"
                                : "border-border/80 bg-card hover:bg-muted/30"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-bold text-foreground text-xs leading-snug">
                                {tpl.activity}
                              </span>
                              <Badge
                                variant={isSelected ? "default" : "secondary"}
                                className="text-[9.5px] shrink-0 font-bold whitespace-nowrap px-2 py-0.5"
                              >
                                {tpl.trade}
                              </Badge>
                            </div>

                            {/* Metric Tags Row */}
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-500/10 text-rose-700 dark:text-rose-300 font-semibold border border-rose-500/20 whitespace-nowrap">
                                <AlertTriangle className="size-3 shrink-0" />
                                <span>{tpl.hazards.length} {isEs ? "Riesgos" : "Hazards"}</span>
                              </span>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 font-semibold border border-emerald-500/20 whitespace-nowrap">
                                <CheckCircle2 className="size-3 shrink-0" />
                                <span>{tpl.controlMeasures.length} {isEs ? "Controles" : "Controls"}</span>
                              </span>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-primary/10 text-primary font-semibold border border-primary/20 whitespace-nowrap">
                                <HardHat className="size-3 shrink-0" />
                                <span>{tpl.requiredPPE.length} {isEs ? "EPP" : "PPE"}</span>
                              </span>
                            </div>

                            {/* OSHA Citation */}
                            {tpl.oshaStandard && (
                              <div className="flex items-center gap-1.5 text-[9.5px] text-muted-foreground pt-1 border-t border-border/40 font-mono">
                                <Shield className="size-3 text-primary shrink-0" />
                                <span className="truncate">{tpl.oshaStandard}</span>
                              </div>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Step 1 Continue Button */}
              <Button
                type="button"
                onClick={() => setCurrentStep(2)}
                disabled={!selectedTemplateId}
                className="w-full h-12 text-xs font-black bg-primary hover:bg-primary/95 text-white shadow-md gap-2 rounded-2xl cursor-pointer active:scale-[0.99] transition-all disabled:opacity-50"
              >
                <span>{isEs ? "Leer Instrucciones de Plantilla (Paso 2)" : "Read Template Instructions (Step 2)"}</span>
                <ArrowRight className="size-4" />
              </Button>
            </div>
          )}

          {/* ========================================================= */}
          {/* STEP 2: READ INSTRUCTIONS (Hazards, PPE, Controls)       */}
          {/* ========================================================= */}
          {currentStep === 2 && (
            <div className="space-y-3.5">
              {/* Active Template Banner */}
              <div className="p-3.5 rounded-2xl border border-primary/30 bg-primary/8 flex items-start justify-between gap-2 shadow-2xs">
                <div className="space-y-1 min-w-0">
                  <span className="text-[10px] font-bold text-primary uppercase tracking-wider">
                    {isEs ? "Instrucciones de Plantilla" : "Template Instructions"}
                  </span>
                  <h3 className="text-xs font-black text-foreground leading-snug">
                    {activityName}
                  </h3>
                  {currentTemplate?.oshaStandard && (
                    <p className="font-mono text-[9.5px] text-muted-foreground truncate">
                      {currentTemplate.oshaStandard}
                    </p>
                  )}
                </div>
                <Badge className="bg-primary text-white text-[9.5px] font-bold shrink-0">
                  {currentTemplate?.trade || "Construction"}
                </Badge>
              </div>

              {/* Protocol Banner */}
              <div className="rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/10 via-primary/5 to-card p-3 shadow-2xs flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-1.5 rounded-xl bg-primary/15 text-primary shrink-0">
                    <Sparkles className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-foreground truncate">{isEs ? "Protocolo Pre-Tarea Cal/OSHA" : "Cal/OSHA Pre-Task Protocol"}</p>
                    <p className="text-[10px] text-muted-foreground truncate">{isEs ? "Revisa los controles obligatorios antes de iniciar" : "Review mandatory controls before work begins"}</p>
                  </div>
                </div>
                <InvisibleAIPill label="Cal/OSHA" confidence="100%" />
              </div>

              {/* Step 2A: Potential Hazards */}
              <Card className="shadow-xs border-border/80 rounded-3xl">
                <CardHeader className="pb-2.5">
                  <CardTitle className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                    <AlertTriangle className="size-4 text-rose-600 dark:text-rose-400 shrink-0" />
                    <span>{isEs ? `A. Riesgos Identificados (${hazards.length})` : `A. Identified Hazards (${hazards.length})`}</span>
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground">
                    {isEs ? "Riesgos potenciales de seguridad y salud asociados con esta actividad:" : "Potential safety and health risks associated with this activity:"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 pt-0 text-xs">
                  {hazards.map((hazard, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between p-3 rounded-2xl border border-rose-500/20 bg-rose-500/5 gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="flex size-4.5 items-center justify-center rounded-full bg-rose-500/20 text-rose-700 dark:text-rose-300 text-[10px] font-bold shrink-0">
                          {i + 1}
                        </span>
                        <span className="leading-snug text-xs font-medium text-foreground">{hazard}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setHazards((prev) => prev.filter((_, idx) => idx !== i))
                          setHazardError("")
                        }}
                        className="text-muted-foreground hover:text-destructive p-1 shrink-0 transition-colors cursor-pointer"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  ))}

                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center gap-2">
                      <Input
                        placeholder={isEs ? "Agregar riesgo personalizado..." : "Add custom activity hazard..."}
                        value={newHazard}
                        maxLength={160}
                        aria-invalid={Boolean(hazardError)}
                        onChange={(e) => {
                          setNewHazard(e.target.value)
                          if (hazardError) setHazardError("")
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault()
                            handleAddHazard()
                          }
                        }}
                        className={`text-xs h-10 rounded-2xl ${hazardError ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
                      />
                      <Button type="button" size="sm" onClick={handleAddHazard} className="h-10 px-3.5 gap-1 rounded-2xl font-bold shrink-0 cursor-pointer">
                        <Plus className="size-3.5" /> {isEs ? "Agregar" : "Add"}
                      </Button>
                    </div>
                    {hazardError && (
                      <p role="alert" className="text-[11px] font-medium text-destructive px-1">
                        {hazardError}
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Step 2B: Mandatory PPE Matrix */}
              <Card className="shadow-xs border-border/80 rounded-3xl">
                <CardHeader className="pb-2.5">
                  <CardTitle className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                    <HardHat className="size-4 text-primary shrink-0" />
                    <span>{isEs ? `B. Matriz de EPP Obligatorio (${ppeList.length} Elementos)` : `B. Mandatory PPE Matrix (${ppeList.length} Items)`}</span>
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground">
                    {isEs ? "Equipo de Protección Personal requerido para el personal en obra:" : "Required Personal Protective Equipment for on-site personnel:"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-1.5 pt-0 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ppeList.map((ppe, i) => (
                      <div
                        key={i}
                        className="flex items-center gap-2 p-3 rounded-2xl bg-background border border-border/60 shadow-2xs"
                      >
                        <Shield className="size-4 text-primary shrink-0" />
                        <span className="text-xs font-medium text-foreground">{ppe}</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Step 2C: Control Measures & Safe Work Procedures */}
              <Card className="shadow-xs border-border/80 rounded-3xl">
                <CardHeader className="pb-2.5">
                  <CardTitle className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
                    <span>{isEs ? `C. Medidas de Control y Salvaguardas (${controls.length})` : `C. Control Measures & Safeguards (${controls.length})`}</span>
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground">
                    {isEs ? "Controles de ingeniería, administrativos y procedimientos requeridos:" : "Engineering, administrative, and procedural safeguards required:"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 pt-0 text-xs">
                  {controls.map((control, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between p-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
                        <span className="leading-snug text-xs font-medium text-foreground">{control}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setControls((prev) => prev.filter((_, idx) => idx !== i))
                          setControlError("")
                        }}
                        className="text-muted-foreground hover:text-destructive p-1 shrink-0 transition-colors cursor-pointer"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  ))}

                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center gap-2">
                      <Input
                        placeholder={isEs ? "Agregar control de ingeniería..." : "Add custom engineering control..."}
                        value={newControl}
                        maxLength={160}
                        aria-invalid={Boolean(controlError)}
                        onChange={(e) => {
                          setNewControl(e.target.value)
                          if (controlError) setControlError("")
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault()
                            handleAddControl()
                          }
                        }}
                        className={`text-xs h-10 rounded-2xl ${controlError ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
                      />
                      <Button type="button" size="sm" onClick={handleAddControl} className="h-10 px-3.5 gap-1 rounded-2xl font-bold shrink-0 cursor-pointer">
                        <Plus className="size-3.5" /> {isEs ? "Agregar" : "Add"}
                      </Button>
                    </div>
                    {controlError && (
                      <p role="alert" className="text-[11px] font-medium text-destructive px-1">
                        {controlError}
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Step 2 Navigation Buttons */}
              <div className="flex items-center gap-2 pt-2 pb-6">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCurrentStep(1)}
                  className="flex-1 h-12 text-xs font-bold rounded-2xl cursor-pointer"
                >
                  <ArrowLeft className="size-4 mr-1" />
                  <span>{isEs ? "Elegir Plantilla" : "Choose Template"}</span>
                </Button>

                <Button
                  type="button"
                  onClick={() => setCurrentStep(3)}
                  className="flex-1 h-12 text-xs font-black bg-primary hover:bg-primary/95 text-white rounded-2xl shadow-md cursor-pointer"
                >
                  <span>{isEs ? "Seleccionar Cuadrilla y Firmar" : "Select Crew & Sign"}</span>
                  <ArrowRight className="size-4 ml-1" />
                </Button>
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* STEP 3: SELECT CREW AND SIGN                             */}
          {/* ========================================================= */}
          {currentStep === 3 && (
            <div className="space-y-3.5">
              {/* Selected Plan Summary Banner */}
              <div className="p-3 rounded-2xl bg-muted/60 border border-border/60 flex items-center justify-between text-xs">
                <div className="min-w-0 pr-2">
                  <p className="text-[10px] text-muted-foreground uppercase font-bold">{isEs ? "Alcance" : "Scope"}</p>
                  <p className="font-bold text-foreground truncate">{activityName}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setCurrentStep(2)}
                  className="text-[11px] text-primary hover:underline font-bold shrink-0 cursor-pointer"
                >
                  {isEs ? "Revisar Instrucciones →" : "Review Instructions →"}
                </button>
              </div>

              {/* Step 3A: Mark Attending Crew (8-Man Roster / QR Badge Scan) */}
              <Card className="shadow-xs border-border/80 rounded-3xl">
                <CardHeader className="pb-3">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5 truncate">
                        <span className="flex size-5 items-center justify-center rounded-full bg-primary text-white text-[10px] font-black shrink-0">
                          3A
                        </span>
                        <Users className="size-4 shrink-0" />
                        <span>{isEs ? "Confirmación de Cuadrilla" : "Crew Acknowledgment (8-Man Roster)"}</span>
                      </CardTitle>
                      <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-bold px-2 py-0.5 shrink-0">
                        {attendingCrew.length} / {crew.length} {isEs ? "Firmados" : "Signed"}
                      </Badge>
                    </div>

                    {/* Quick Crew Action Buttons */}
                    <div className="grid grid-cols-2 gap-2 pt-0.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={repeatLastCrew}
                        className="w-full text-xs h-9 px-2 text-primary border-primary/30 hover:bg-primary/10 rounded-xl font-bold gap-1.5 shadow-2xs cursor-pointer"
                      >
                        <span>{t.repeatLastCrew || "Repeat Last Crew"}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setShowQRModal(true)}
                        className="w-full text-xs h-9 px-2 gap-1.5 rounded-xl font-bold bg-muted hover:bg-muted/80 shadow-2xs cursor-pointer text-foreground"
                      >
                        <QrCode className="size-3.5 text-primary" />
                        <span>{isEs ? "Registro QR Cuadrilla" : "QR Crew Sign-In"}</span>
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3.5 pt-0 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    {crew.map((worker) => {
                      const isAcknowledged = activeCrewIds.includes(worker.id)
                      return (
                        <div
                          key={worker.id}
                          onClick={() => toggleWorkerActive(worker.id)}
                          className={`p-3 rounded-2xl border flex items-center justify-between cursor-pointer transition-all active:scale-[0.98] ${
                            isAcknowledged
                              ? "border-primary bg-primary/8 text-foreground font-bold shadow-2xs ring-1 ring-primary/25"
                              : "border-border/70 bg-muted/20 opacity-70 hover:opacity-100"
                          }`}
                        >
                          <span className="truncate text-xs">{worker.name}</span>
                          {isAcknowledged ? (
                            <CheckSquare className="size-4 text-primary shrink-0 ml-1" />
                          ) : (
                            <Square className="size-4 text-muted-foreground shrink-0 ml-1" />
                          )}
                        </div>
                      )
                    })}
                  </div>
                </CardContent>
              </Card>

              {/* Step 3B: Foreman Signature + Timestamp */}
              <Card className="shadow-xs border-border/80 rounded-3xl">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                      <span className="flex size-5 items-center justify-center rounded-full bg-primary text-white text-[10px] font-black shrink-0">
                        3B
                      </span>
                      <UserCheck className="size-4 shrink-0 text-primary" />
                      <span>Foreman Signature & Timestamp</span>
                    </CardTitle>
                    <span className="text-[10px] font-mono text-muted-foreground">
                      {new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                  <CardDescription className="text-xs text-muted-foreground">
                    Certify that all hazards, PPE, and controls were briefed to the crew:
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 pt-0 text-xs">
                  <SignaturePad
                    onSave={setSignatureData}
                    initialValue={signatureData}
                    foremanName={foremanName}
                    label="Foreman Pre-Task Verification Signature"
                  />
                </CardContent>
              </Card>

              {/* Action Buttons: Generate Signed PDF + Submit Pre-Task Plan */}
              <div className="space-y-2.5 pt-1 pb-8">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setCurrentStep(2)}
                    className="flex-1 h-11 text-xs font-bold rounded-2xl cursor-pointer"
                  >
                    <ArrowLeft className="size-4 mr-1" />
                    <span>Instructions</span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleDownloadActivePdf}
                    className="flex-1 h-11 text-xs font-bold text-primary border-primary/40 hover:bg-primary/10 gap-2 rounded-2xl shadow-2xs cursor-pointer active:scale-[0.99] transition-all"
                  >
                    <FileDown className="size-4" />
                    <span>Export PDF</span>
                  </Button>
                </div>

                <Button
                  type="button"
                  onClick={handleSubmit}
                  disabled={isSubmitting || attendingCrew.length === 0 || !signatureData}
                  className="w-full h-12 text-xs font-black bg-gradient-to-r from-primary to-orange-600 hover:from-primary/95 hover:to-orange-700 text-white shadow-md gap-2 rounded-2xl cursor-pointer active:scale-[0.99] transition-all disabled:opacity-50"
                >
                  <Send className="size-4" />
                  <span>
                    {isSubmitting
                      ? "Transmitting & Archiving JHA..."
                      : "Email to GC Safety Coordinator & Archive in Supabase"}
                  </span>
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: BOSS MONITOR (Review, Crew Verify, Boss Sign-off) */}
      {/* ========================================================= */}
      {activeTab === "monitor" && (
        <div className="space-y-3.5">
          {/* Sub-filter tabs */}
          <div className="flex items-center justify-between gap-1 p-1 rounded-xl bg-muted/60 border border-border/60 text-xs">
            <button
              onClick={() => setBossFilter("all")}
              className={`flex-1 py-1.5 rounded-lg text-center font-bold transition-all cursor-pointer ${
                bossFilter === "all" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"
              }`}
            >
              All ({allJhaSubmissions.length})
            </button>
            <button
              onClick={() => setBossFilter("pending")}
              className={`flex-1 py-1.5 rounded-lg text-center font-bold transition-all cursor-pointer ${
                bossFilter === "pending" ? "bg-amber-500 text-white shadow-xs" : "text-muted-foreground"
              }`}
            >
              Pending Boss Sign-off ({allJhaSubmissions.filter((s) => !s.data?.bossApproval).length})
            </button>
            <button
              onClick={() => setBossFilter("approved")}
              className={`flex-1 py-1.5 rounded-lg text-center font-bold transition-all cursor-pointer ${
                bossFilter === "approved" ? "bg-emerald-600 text-white shadow-xs" : "text-muted-foreground"
              }`}
            >
              Approved ({allJhaSubmissions.filter((s) => s.data?.bossApproval).length})
            </button>
          </div>

          {filteredBossJhas.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-border/80 p-8 text-center space-y-2 bg-muted/20">
              <ClipboardList className="size-8 text-muted-foreground/50 mx-auto" />
              <p className="text-xs font-bold text-foreground">No JHA records found in this view</p>
              <p className="text-[11px] text-muted-foreground">
                Foreman pre-task safety plans will appear here live when submitted from the field.
              </p>
            </div>
          ) : (
            filteredBossJhas.map((item) => {
              const isApproved = Boolean(item.data?.bossApproval)
              const crewList = Array.isArray(item.data?.acknowledgedCrew) ? item.data.acknowledgedCrew : []

              return (
                <div
                  key={item.id}
                  className="rounded-3xl border border-border/80 bg-card p-4 shadow-xs space-y-3 hover:border-primary/40 transition-colors"
                >
                  {/* Card Header with Badges & Jobsite Location */}
                  <div className="space-y-1.5 pb-2 border-b border-border/40">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono text-[10px] font-bold text-muted-foreground bg-muted/80 px-1.5 py-0.5 rounded shrink-0">
                          #{item.id.replace("sub-", "").slice(0, 8)}
                        </span>
                        <span className="text-muted-foreground/60 shrink-0">•</span>
                        <div className="flex items-center gap-1 text-[11px] font-semibold text-muted-foreground truncate">
                          <Building className="size-3 text-primary shrink-0" />
                          <span className="truncate">{item.jobSiteName || activeJob?.name || "Active Jobsite"}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <Badge variant="outline" className="text-[9px] uppercase font-bold px-1.5 py-0 h-4.5">
                          {item.data?.trade || "Structural"}
                        </Badge>
                        <Badge
                          className={`text-[9px] font-bold px-1.5 py-0 h-4.5 ${
                            isApproved
                              ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30"
                              : "bg-amber-500 text-white"
                          }`}
                        >
                          {isApproved ? (isEs ? "Aprobado por Jefe ✓" : "Boss Approved ✓") : (isEs ? "Pendiente Firma" : "Pending Sign-Off")}
                        </Badge>
                      </div>
                    </div>

                    <h4 className="text-xs font-bold text-foreground leading-snug">
                      {item.data?.activityName || item.title}
                    </h4>
                  </div>

                  {/* Acknowledged Crew Roster Chips */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-muted-foreground font-semibold flex items-center gap-1">
                        <Users className="size-3 text-primary" />
                        <span>Acknowledged Crew ({crewList.length} Workers):</span>
                      </span>
                      <span className="text-[10px] font-mono text-muted-foreground">
                        {item.timestamp || "Today"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                      {crewList.slice(0, 4).map((name: string, idx: number) => (
                        <span
                          key={idx}
                          className="text-[10px] font-semibold bg-muted px-2 py-0.5 rounded-lg border border-border/50 text-foreground"
                        >
                          {name}
                        </span>
                      ))}
                      {crewList.length > 4 && (
                        <span className="text-[10px] font-semibold text-muted-foreground bg-muted/60 px-1.5 py-0.5 rounded-lg">
                          +{crewList.length - 4} more
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Foreman Signature Indicator */}
                  <div className="flex items-center justify-between text-[11px] bg-muted/30 p-2 rounded-xl">
                    <span className="text-muted-foreground">
                      Foreman: <strong className="text-foreground">{item.foremanName || "Field Foreman"}</strong>
                    </span>
                    <span className="text-[10.5px] font-semibold text-emerald-700 flex items-center gap-1">
                      <Check className="size-3 text-emerald-600" />
                      <span>Signature Verified</span>
                    </span>
                  </div>

                  {/* Boss Approval Seal (if already approved) */}
                  {isApproved && (
                    <div className="text-[11px] bg-emerald-500/10 p-2.5 rounded-xl border border-emerald-500/25 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                          <ShieldCheck className="size-3.5" />
                          <span>Superintendent Sign-Off Certified</span>
                        </span>
                        <span className="text-[9.5px] font-mono text-emerald-700">
                          {item.data?.bossApprovedAt ? new Date(item.data.bossApprovedAt).toLocaleDateString() : "Approved"}
                        </span>
                      </div>
                      {item.data?.bossNotes && (
                        <p className="text-foreground leading-relaxed font-medium">
                          {item.data.bossNotes}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Action Bar */}
                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleDownloadSavedPdf(item)}
                      className="flex-1 h-9 text-xs font-bold gap-1.5 rounded-xl cursor-pointer"
                    >
                      <Download className="size-3.5" />
                      <span>{isEs ? "Descargar PDF" : "Download PDF"}</span>
                    </Button>

                    {!isApproved && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          setApprovingId(item.id)
                          setBossNotesInput("")
                        }}
                        className="flex-1 h-9 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs gap-1.5 cursor-pointer"
                      >
                        <Check className="size-3.5" />
                        <span>{isEs ? "Firmar y Aprobar" : "Sign-Off & Approve"}</span>
                      </Button>
                    )}
                  </div>

                  {/* Inline Boss Approval Drawer */}
                  {approvingId === item.id && (
                    <div className="pt-2 border-t border-border/60 space-y-2 animate-in fade-in duration-150">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-foreground">
                          Superintendent Sign-off Notes:
                        </label>
                        <span className="text-[10px] text-muted-foreground font-mono">
                          {bossNotesInput.length}/350
                        </span>
                      </div>
                      <Textarea
                        value={bossNotesInput}
                        maxLength={350}
                        onChange={(e) => setBossNotesInput(e.target.value)}
                        placeholder="Add review notes (e.g., Pre-task controls verified in field with crew)..."
                        className="text-xs rounded-xl min-h-[64px]"
                      />
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setApprovingId(null)}
                          className="flex-1 text-xs h-8"
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={isProcessingBossApproval}
                          onClick={() => handleBossSignOff(item)}
                          className="flex-1 text-xs h-8 font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          {isProcessingBossApproval ? "Certifying..." : "Confirm Sign-Off"}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: FOREMAN SIGNED JHA ARCHIVE                         */}
      {/* ========================================================= */}
      {activeTab === "my_reports" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between pb-1">
            <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
              {isEs ? "Mis Planes JHA Firmados" : "My Signed JHA Pre-Task Plans"}
            </span>
            <Badge variant="outline" className="text-[10px] font-bold">
              {allJhaSubmissions.length} {isEs ? "Archivados" : "Archived"}
            </Badge>
          </div>

          {allJhaSubmissions.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-border/80 p-8 text-center space-y-2 bg-muted/20">
              <ClipboardList className="size-8 text-muted-foreground/50 mx-auto" />
              <p className="text-xs font-bold text-foreground">{isEs ? "Aún no hay registros JHA" : "No JHA records logged yet"}</p>
              <p className="text-[11px] text-muted-foreground">
                {isEs
                  ? "Los planes de seguridad previos que completes aparecerán aquí con descarga oficial en PDF."
                  : "Pre-task safety plans you complete will appear here with official PDF download buttons."}
              </p>
            </div>
          ) : (
            allJhaSubmissions.map((item) => (
              <div
                key={item.id}
                className="rounded-3xl border border-border/80 bg-card p-4 shadow-xs space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono text-muted-foreground bg-muted/80 px-1.5 py-0.5 rounded">
                    {item.timestamp || "Today"}
                  </span>
                  <Badge
                    className={`text-[9px] font-bold px-1.5 py-0 h-4.5 ${
                      item.data?.bossApproval
                        ? "bg-emerald-500/15 text-emerald-800 border-emerald-500/30"
                        : "bg-blue-500/15 text-blue-800 border-blue-500/30"
                    }`}
                  >
                    {item.data?.bossApproval ? "Boss Approved ✓" : "Field Archived"}
                  </Badge>
                </div>

                <h4 className="text-xs font-bold text-foreground leading-snug">
                  {item.data?.activityName || item.title}
                </h4>

                <div className="text-[11px] text-muted-foreground flex items-center justify-between bg-muted/30 p-2 rounded-xl">
                  <span>{item.data?.trade || "Construction"}</span>
                  <span>{item.data?.acknowledgedCrew?.length || 0} Workers Signed</span>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleDownloadSavedPdf(item)}
                  className="w-full h-9 text-xs font-bold gap-1.5 rounded-xl cursor-pointer"
                >
                  <Download className="size-3.5 text-primary" />
                  <span>{isEs ? "Descargar PDF JHA Firmado" : "Download Signed JHA PDF"}</span>
                </Button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Touchless QR Code Crew Sign-In Bottom Drawer */}
      {showQRModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="fixed inset-0" onClick={() => setShowQRModal(false)} />
          <div className="relative z-10 w-full max-w-lg rounded-t-3xl bg-card p-5 pb-8 shadow-2xl border-t border-border space-y-3.5 text-center animate-in slide-in-from-bottom duration-200 safe-area-bottom">
            <div className="w-12 h-1.5 bg-muted-foreground/30 rounded-full mx-auto" />

            <div className="flex items-center justify-between pb-2 border-b border-border/60">
              <div className="flex items-center gap-2 text-left">
                <div className="flex size-7 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <QrCode className="size-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                    {isEs ? "Registro JHA sin Contacto" : "Touchless JHA Crew Sign-In"}
                  </h3>
                  <p className="text-[10.5px] text-muted-foreground">{isEs ? "Escanea con la cámara para firmar en obra" : "Scan with mobile camera to sign on-site"}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowQRModal(false)}
                className="size-7 rounded-full bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground font-bold text-xs transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="flex justify-center py-1">
              <div className="p-3.5 bg-white rounded-3xl shadow-sm border border-slate-200">
                <img
                  src="https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=https://sitefirstcheck.app/jha-sign/apex-tower-8841"
                  alt="Crew JHA QR Code"
                  className="size-38 rounded-xl"
                />
              </div>
            </div>

            <div className="p-2.5 rounded-2xl bg-muted/40 border border-border/60 text-xs">
              <span className="font-mono text-[11px] text-primary font-bold">
                JOB #{activeJob.jobNumber || "8841"} • {activeJob.name}
              </span>
            </div>

            <Button
              type="button"
              onClick={() => {
                repeatLastCrew()
                setShowQRModal(false)
              }}
              className="w-full h-12 text-xs font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-md rounded-2xl cursor-pointer active:scale-[0.99] transition-all"
            >
              {isEs ? "Simular 4 Firmas de Trabajadores" : "Simulate 4 Worker Sign-Ins Received"}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

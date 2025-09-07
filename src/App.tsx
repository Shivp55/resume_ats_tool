import React, { useRef, useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Download, FileText, Wand2, Filter, Copy, Check, Sparkles, Globe, KeyRound, Shield } from "lucide-react";
import * as docx from "docx";

/**
 * ATS Resume Aligner PRO — Netlify + CloudConvert
 * - Input: .doc / .docx / .txt
 * - Output: .docx or .doc (via Netlify Function -> CloudConvert)
 * - Job Feed: Greenhouse + Lever + Ashby with timeframe filters, keyword search, default country
 * - OpenAI tailoring + ATS score/keyword audit
 */

type Job = {
  id: string;
  title: string;
  company: string;
  location: string;
  url: string;
  source: string;
  updated: string | number;
};

type TimeRange = "24h" | "2d" | "7d";

export default function App() {
  // -------- Profile/Resume Inputs --------
  const [resume, setResume] = useState("");
  const [jd, setJd] = useState(""); // Job Description field (prominent)
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [location, setLocation] = useState("");
  const [portfolio, setPortfolio] = useState("");
  const [atsMode, setAtsMode] = useState(true);
  const [copied, setCopied] = useState(false);

  // -------- Export format --------
  const [exportFormat, setExportFormat] = useState<"docx"|"doc">("docx");

  // -------- OpenAI Integration --------
  const [apiKey, setApiKey] = useState("");
  const [rememberKey, setRememberKey] = useState(false);
  const [aiResume, setAiResume] = useState("");
  const [aiCover, setAiCover] = useState("");
  const [aiError, setAiError] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  // -------- ATS Audit --------
  const [atsScore, setAtsScore] = useState<number | null>(null);
  const [missingKeywords, setMissingKeywords] = useState<string[]>([]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("openai_key");
      if (saved) { setApiKey(saved); setRememberKey(true); }
    } catch {}
  }, []);
  useEffect(() => {
    try {
      if (rememberKey && apiKey) localStorage.setItem("openai_key", apiKey);
      else localStorage.removeItem("openai_key");
    } catch {}
  }, [rememberKey, apiKey]);

  // -------- Job scan --------
  const [jobRole, setJobRole] = useState("");
  const [jobLocation, setJobLocation] = useState("");
  const [timeRange, setTimeRange] = useState<TimeRange>("24h");
  const [jobsLoading, setJobsLoading] = useState(false);
  const [jobsError, setJobsError] = useState("");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobKeywords, setJobKeywords] = useState(""); // multi-keyword search like LinkedIn

  // Try to default location to country from browser locale
  useEffect(() => {
    if (!jobLocation && typeof navigator !== "undefined") {
      const loc = (navigator.language || "").split("-")[1]; // e.g., en-US -> US
      if (loc) {
        const map:any = { US:"United States", GB:"United Kingdom", IN:"India", IE:"Ireland", CA:"Canada", AU:"Australia", DE:"Germany", FR:"France", SG:"Singapore", NL:"Netherlands" };
        setJobLocation(map[loc] || loc);
      }
    }
  }, []);

  const GH_HANDLES = ["stripe","airbnb","datadog","brex","dropbox","roblox","square","notion","rivian","palantir","discord","figma","openzeppelin","zapier","hightouch","linear","ramp","loom"];
  const LEVER_HANDLES = ["openai","canva","affirm","doordash","robinhood","niantic","twitch","benchling","grammarly","rippling","databricks","mercury","opendoor","waymo","fivetran","cloudflare"];
  const ASHBY_COMPANIES = ["anthropic","perplexity","retool","hex","sourcegraph","sentry","posthog","webflow","vercel","deepl"];

  const resumeDocRef = useRef<HTMLDivElement|null>(null);
  const coverRef = useRef<HTMLDivElement|null>(null);

  // ---------- Helpers ----------
  const withinRange = (d:any) => {
    const t = typeof d === "number" ? d : Date.parse(d || "");
    if (!Number.isFinite(t)) return false;
    const diff = Date.now() - t;
    if (timeRange === "24h") return diff <= 24*60*60*1000;
    if (timeRange === "2d")  return diff <= 2*24*60*60*1000;
    return diff <= 7*24*60*60*1000; // 7d
  };
  const fmtDate = (d:any) => {
    try { const t = typeof d === "number" ? d : Date.parse(d || ""); return new Date(t).toLocaleString(); } catch { return ""; }
  };
  const matchLocation = (loc:string) => !jobLocation || (loc || "").toLowerCase().includes(jobLocation.toLowerCase());
  const matchRole = (title:string) => !jobRole || (title || "").toLowerCase().includes(jobRole.toLowerCase());
  const matchKeywords = (title:string) => {
    const raw = (jobKeywords || "").trim();
    if (!raw) return true;
    const tokens = raw.split(/[, ]+/).filter(Boolean).map(s=>s.toLowerCase());
    const hay = (title || "").toLowerCase();
    // "LinkedIn-like": if user typed multiple, match if any token appears (OR). Hold Alt for AND would be ideal; keep OR now.
    return tokens.some(tok => hay.includes(tok));
  };
  function splitByNewline(content?:string) { return (content || "").split("\\n"); }

  // ---------- CloudConvert helpers ----------
  async function blobToBase64(blob: Blob) {
    const arrayBuf = await blob.arrayBuffer();
    const bytes = new Uint8Array(arrayBuf);
    let binary = "";
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }
  function base64ToBlob(base64: string, contentType: string) {
    const byteChars = atob(base64);
    const byteNumbers = new Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) byteNumbers[i] = byteChars.charCodeAt(i);
    const byteArray = new Uint8Array(byteNumbers);
    return new Blob([byteArray], { type: contentType });
  }
  async function convertViaCloudConvert(direction: "doc-to-docx"|"docx-to-doc", filename: string, blob: Blob) {
    const b64 = await blobToBase64(blob);
    const resp = await fetch("/.netlify/functions/convert", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ direction, filename, data: b64 })
    });
    if (!resp.ok) throw new Error(await resp.text());
    const out = await resp.json();
    const outBlob = base64ToBlob(out.data, out.contentType);
    return { filename: out.filename, blob: outBlob };
  }

  // ---------- File Upload (.doc / .docx / .txt) ----------
  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.name.toLowerCase().endsWith(".docx")) {
        const arrayBuffer = await file.arrayBuffer();
        const mammoth = await import("mammoth/mammoth.browser");
        const { value } = await mammoth.extractRawText({ arrayBuffer });
        setResume((value || "").trim());
      } else if (file.name.toLowerCase().endsWith(".doc")) {
        const { blob } = await convertViaCloudConvert("doc-to-docx", file.name, file);
        const arrayBuffer = await blob.arrayBuffer();
        const mammoth = await import("mammoth/mammoth.browser");
        const { value } = await mammoth.extractRawText({ arrayBuffer });
        setResume((value || "").trim());
      } else if (file.name.toLowerCase().endsWith(".txt")) {
        const text = await file.text();
        setResume(text.trim());
      } else {
        alert("Unsupported file. Please upload a .doc, .docx, or .txt file.");
      }
    } catch (err) {
      console.error(err);
      alert("Upload/convert failed. Check the Netlify function and CloudConvert key.");
    }
  }

  // ---------- Export as .docx/.doc ----------
  async function buildDocxBlobFromText(content: string) {
    const { Document, Packer, Paragraph, TextRun } = docx as any;
    const paragraphs = splitByNewline(content).map((line) => new Paragraph({ children: [new TextRun(line)] }));
    const d = new Document({ sections: [{ properties: {}, children: paragraphs }] });
    return await Packer.toBlob(d);
  }

  async function exportText(content: string, baseName: string, wantDoc=false) {
    const docxBlob = await buildDocxBlobFromText(content);
    if (!wantDoc) {
      const url = URL.createObjectURL(docxBlob);
      const a = document.createElement("a");
      a.href = url; a.download = `${baseName}.docx`; a.click();
      return;
    }
    try {
      const { filename, blob } = await convertViaCloudConvert("docx-to-doc", `${baseName}.docx`, docxBlob);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = filename; a.click();
    } catch (err) {
      console.error(err);
      alert("DOC export failed. Downloading DOCX instead.");
      const url = URL.createObjectURL(docxBlob);
      const a = document.createElement("a");
      a.href = url; a.download = `${baseName}.docx`; a.click();
    }
  }

  async function exportResume(autoDoc=false) {
    const content = (aiResume || resumeDocRef.current?.innerText || "").trim();
    if (!content) return;
    await exportText(content, `${name || "resume"}-tailored`, autoDoc || exportFormat==="doc");
  }
  async function exportCoverLetter(autoDoc=false) {
    const content = (aiCover || coverRef.current?.innerText || "").trim();
    if (!content) return;
    await exportText(content, `${name || "cover-letter"}`, autoDoc || exportFormat==="doc");
  }

  // ---------- ATS keyword audit ----------
  useEffect(() => {
    const text = (aiResume || resume).toLowerCase();
    const jdText = (jd || "").toLowerCase();
    if (!jdText) { setAtsScore(null); setMissingKeywords([]); return; }
    // naive keyword extraction (JD): split by non-letters, keep tokens length>=3, frequency
    const tokens = jdText.split(/[^a-z0-9+\-#./ ]+/).join(" ").split(/\s+/).filter(w => w && w.length >= 3);
    const freq = new Map<string, number>();
    for (const t of tokens) freq.set(t, (freq.get(t)||0)+1);
    const sorted = Array.from(freq.entries()).sort((a,b)=>b[1]-a[1]).slice(0,60).map(([w])=>w);
    const present = sorted.filter(k => text.includes(k));
    const missing = sorted.filter(k => !text.includes(k));
    const score = Math.round((present.length / (sorted.length || 1)) * 100);
    setAtsScore(score);
    setMissingKeywords(missing.slice(0,20));
  }, [jd, resume, aiResume]);

  // ---------- OpenAI: generate tailored resume + letter ----------
  async function runOpenAI() {
    setAiError("");
    if (!apiKey) { setAiError("Add your OpenAI API key (different from ChatGPT Plus login)."); return null; }
    if (!jd || !resume) { setAiError("Please provide both a job description and your resume."); return null; }
    setAiLoading(true);
    try {
      const sys = "You are an expert resume writer. Rewrite the candidate's resume to align to the job description without inventing facts. Use ATS-safe, single-column text. Return strict JSON with keys: resume, cover_letter.";
      const user = `CANDIDATE\\nName: ${name||""}\\nEmail: ${email||""}\\nPhone: ${phone||""}\\nLocation: ${location||""}\\nPortfolio: ${portfolio||""}\\n\\nCURRENT_RESUME\\n${resume}\\n\\nJOB_DESCRIPTION\\n${jd}\\n\\nREQUIREMENTS\\n- Mirror important keywords when accurate.\\n- Use action verbs and measurable outcomes.\\n- Sections: Header, Summary, Skills, Experience (bullets), Education.\\n- Cover letter: 3 short paragraphs + sign-off with name.`;

      const resp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0.2,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: sys },
            { role: "user", content: user }
          ]
        })
      });
      if (!resp.ok) { const text = await resp.text(); throw new Error(text || `HTTP ${resp.status}`); }
      const data = await resp.json();
      const content = data.choices?.[0]?.message?.content || "{}";
      const parsed = JSON.parse(content);
      setAiResume(parsed.resume || "");
      setAiCover(parsed.cover_letter || "");
      return parsed;
    } catch (e) {
      console.error(e);
      setAiError("OpenAI request failed. Reminder: use an API key with billing enabled.");
      return null;
    } finally { setAiLoading(false); }
  }

  // One-click: Generate & Download (.doc)
  async function generateAndDownloadDoc() {
    const out = await runOpenAI();
    if (!out) return;
    await exportText(out.resume || "", `${name || "resume"}-tailored`, true);
  }
  async function generateCoverAndDownloadDoc() {
    const out = await runOpenAI();
    if (!out) return;
    await exportText(out.cover_letter || "", `${name || "cover-letter"}`, true);
  }

  // ---------- Job Fetchers ----------
  async function fetchGreenhouse(handle:string): Promise<Job[]> {
    try {
      const r = await fetch(`https://boards-api.greenhouse.io/v1/boards/${handle}/jobs?content=true`);
      if (!r.ok) return [];
      const data = await r.json();
      return (data.jobs || [])
        .map((j:any) => ({
          id: `gh-${handle}-${j.id}`,
          title: j.title,
          company: handle,
          location: j.location?.name || "",
          url: j.absolute_url,
          source: "Greenhouse",
          updated: j.updated_at || j.created_at
        }));
    } catch { return []; }
  }
  async function fetchLever(handle:string): Promise<Job[]> {
    try {
      const r = await fetch(`https://api.lever.co/v0/postings/${handle}?mode=json`);
      if (!r.ok) return [];
      const data = await r.json();
      return (data || [])
        .map((j:any) => ({
          id: `lv-${handle}-${j.id}`,
          title: j.text || j.title,
          company: handle,
          location: (j.categories && j.categories.location) || "",
          url: j.hostedUrl || j.applyUrl || "",
          source: "Lever",
          updated: j.createdAt
        }));
    } catch { return []; }
  }
  async function fetchAshby(company:string): Promise<Job[]> {
    try {
      const r = await fetch(`https://api.ashbyhq.com/job-board/api/company/${company}`);
      if (!r.ok) return [];
      const data = await r.json();
      const jobs = (data.jobs || []).map((j:any) => ({
        id: `as-${company}-${j.id}`,
        title: j.title,
        company,
        location: (j.location && (j.location.name || j.location.location || "")) || "",
        url: `https://jobs.ashbyhq.com/${company}/${j.id}`,
        source: "Ashby",
        updated: j.updatedAt || j.createdAt || j.postedAt || Date.now()
      }));
      return jobs;
    } catch { return []; }
  }

  async function scanJobs() {
    setJobsError("");
    setJobsLoading(true);
    try {
      let results: Job[] = [];
      for (const h of GH_HANDLES) results = results.concat(await fetchGreenhouse(h));
      for (const h of LEVER_HANDLES) results = results.concat(await fetchLever(h));
      for (const c of ASHBY_COMPANIES) results = results.concat(await fetchAshby(c));

      // Apply time filter, role, keywords, location
      const filtered = results
        .filter((j) => withinRange(j.updated))
        .filter((j) => matchRole(j.title))
        .filter((j) => matchKeywords(j.title))
        .filter((j) => matchLocation(j.location));

      // Sort newest first
      filtered.sort((a, b) => {
        const ta = typeof a.updated === "number" ? a.updated : Date.parse(a.updated || "");
        const tb = typeof b.updated === "number" ? b.updated : Date.parse(b.updated || "");
        return (tb || 0) - (ta || 0);
      });

      setJobs(filtered);
      if (!filtered.length) setJobsError("No matching roles found in the selected timeframe.");
    } catch (e) {
      console.error(e);
      setJobsError("Scan failed. Some boards may block browser requests.");
    } finally { setJobsLoading(false); }
  }

  return (
    <div className="min-h-screen w-full bg-slate-50 p-6">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Inputs */}
        <div className="lg:col-span-1 space-y-6">
          <Card className="shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-xl flex items-center gap-2"><Sparkles className="h-5 w-5"/> ATS Resume Aligner PRO</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Jane Doe"/></div>
                <div><Label>Email</Label><Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="jane@domain.com"/></div>
                <div><Label>Phone</Label><Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 555 123 4567"/></div>
                <div><Label>Location</Label><Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="City, Country"/></div>
              </div>
              <div><Label>Portfolio / LinkedIn (optional)</Label><Input value={portfolio} onChange={(e) => setPortfolio(e.target.value)} placeholder="linkedin.com/in/you or yoursite.com"/></div>
              <div className="flex items-center gap-3 pt-2"><Switch checked={atsMode} onCheckedChange={setAtsMode} id="ats"/><Label htmlFor="ats">ATS-safe formatting</Label></div>
              <div className="pt-3">
                <Label>Upload Resume (.doc / .docx / .txt)</Label>
                <input type="file" accept=".doc,.docx,.txt" onChange={handleFileUpload} className="mt-2 border rounded p-2 w-full"/>
              </div>
              <div className="pt-3">
                <Label>Job Description (paste full JD)</Label>
                <textarea value={jd} onChange={(e)=>setJd(e.target.value)} className="w-full h-32 border rounded p-2 text-sm" placeholder="Paste the job description here"></textarea>
              </div>
            </CardContent>
          </Card>

          {/* OpenAI + Actions */}
          <Card className="shadow-sm">
            <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><KeyRound className="h-4 w-4"/> OpenAI & Actions</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div>
                <Label className="flex items-center gap-2">OpenAI API key <span className="text-xs text-slate-500">(not your ChatGPT password)</span></Label>
                <Input type="password" value={apiKey} onChange={(e)=>setApiKey(e.target.value)} placeholder="sk-..."/>
                <div className="flex items-center gap-2 mt-2">
                  <Switch checked={rememberKey} onCheckedChange={setRememberKey} id="remember"/>
                  <Label htmlFor="remember" className="text-xs">Store key in this browser only</Label>
                </div>
                {aiError && <div className="text-xs text-red-600 mt-2">{aiError}</div>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button disabled={aiLoading} onClick={runOpenAI}><Wand2 className="h-4 w-4 mr-2"/>{aiLoading?"Generating...":"Preview resume & letter"}</Button>
                <Button disabled={aiLoading} onClick={generateAndDownloadDoc}><Download className="h-4 w-4 mr-2"/>Generate & download resume (.doc)</Button>
                <Button disabled={aiLoading} onClick={generateCoverAndDownloadDoc}><Download className="h-4 w-4 mr-2"/>Generate & download cover (.doc)</Button>
              </div>
              <div className="text-[11px] text-slate-500 flex items-center gap-1"><Shield className="h-3 w-3"/> Your key is kept in your browser and sent only to OpenAI.</div>
            </CardContent>
          </Card>

          {/* ATS Audit */}
          <Card className="shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2"><Filter className="h-4 w-4"/> ATS Keyword Audit</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-sm">Score: <span className={`font-semibold ${atsScore!=null?(atsScore>=85?'text-green-600':atsScore>=60?'text-amber-600':'text-red-600'):""}`}>{atsScore!=null? `${atsScore}%` : "—"}</span></div>
              {missingKeywords.length>0 && (
                <div className="mt-2">
                  <div className="text-xs text-slate-600 mb-1">Missing or weak keywords (top from JD):</div>
                  <div className="flex flex-wrap gap-1">
                    {missingKeywords.map(k => <span key={k} className="text-xs bg-slate-100 px-2 py-1 rounded">{k}</span>)}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: Outputs */}
        <div className="lg:col-span-2">
          <Tabs defaultValue="jobs">
            <TabsList className="grid grid-cols-4 w-full">
              <TabsTrigger value="jobs">Job Feed</TabsTrigger>
              <TabsTrigger value="resume">Tailored Resume</TabsTrigger>
              <TabsTrigger value="cover">Cover Letter</TabsTrigger>
              <TabsTrigger value="keywords">Audit Details</TabsTrigger>
            </TabsList>

            {/* Jobs (with timeframe & keywords) */}
            <TabsContent value="jobs" className="mt-4">
              <Card className="shadow-sm">
                <CardHeader>
                  <CardTitle className="text-base">Open roles by timeframe</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid md:grid-cols-4 gap-3">
                    <div>
                      <Label>Role / title</Label>
                      <Input value={jobRole} onChange={(e)=>setJobRole(e.target.value)} placeholder="e.g., product manager"/>
                    </div>
                    <div>
                      <Label>Keywords (comma or space separated)</Label>
                      <Input value={jobKeywords} onChange={(e)=>setJobKeywords(e.target.value)} placeholder="React, fintech, API"/>
                    </div>
                    <div>
                      <Label>Location (defaults to country)</Label>
                      <Input value={jobLocation} onChange={(e)=>setJobLocation(e.target.value)} placeholder="e.g., Ireland"/>
                    </div>
                    <div>
                      <Label>Timeframe</Label>
                      <select value={timeRange} onChange={(e)=>setTimeRange(e.target.value as TimeRange)} className="border rounded p-2 w-full text-sm">
                        <option value="24h">Past 24 hours</option>
                        <option value="2d">Last 2 days</option>
                        <option value="7d">Past 7 days</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button onClick={scanJobs} disabled={jobsLoading}>{jobsLoading? 'Scanning...' : 'Scan jobs'}</Button>
                    {jobsError && <div className="text-xs text-red-600">{jobsError}</div>}
                  </div>
                  <div className="mt-2 grid gap-3">
                    {jobs.map((j) => (
                      <div key={j.id} className="border rounded-lg p-3 bg-white">
                        <div className="text-sm font-semibold">{j.title}</div>
                        <div className="text-xs text-slate-600">{j.company} • {j.location} • {j.source}</div>
                        <div className="text-[11px] text-slate-500">Updated: {fmtDate(j.updated)}</div>
                        <div className="pt-2">
                          <a href={j.url} className="text-blue-600 underline" target="_blank" rel="noreferrer">Open</a>
                        </div>
                      </div>
                    ))}
                    {!jobsLoading && jobs.length===0 && !jobsError && (
                      <div className="text-sm text-slate-600">No results yet. Try broader role/keywords or expand timeframe.</div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Tailored Resume */}
            <TabsContent value="resume" className="mt-4">
              <Card className="shadow-sm">
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2"><FileText className="h-4 w-4"/> AI-tailored Resume (Preview)</CardTitle>
                  <div className="flex items-center gap-2">
                    <select value={exportFormat} onChange={(e)=>setExportFormat(e.target.value as any)} className="border rounded p-1 text-xs">
                      <option value="docx">Export: .docx</option>
                      <option value="doc">Export: .doc</option>
                    </select>
                    <Button size="sm" onClick={()=>exportResume(false)}><Download className="h-4 w-4 mr-1"/> Download</Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <div ref={resumeDocRef} className={`p-6 whitespace-pre-wrap ${atsMode?"font-sans":""}`}>
                    {aiResume || "Use Preview to generate content, or paste your tailored text here."}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Cover Letter */}
            <TabsContent value="cover" className="mt-4">
              <Card className="shadow-sm">
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2"><FileText className="h-4 w-4"/> AI Cover Letter (Preview)</CardTitle>
                  <div className="flex items-center gap-2">
                    <select value={exportFormat} onChange={(e)=>setExportFormat(e.target.value as any)} className="border rounded p-1 text-xs">
                      <option value="docx">Export: .docx</option>
                      <option value="doc">Export: .doc</option>
                    </select>
                    <Button size="sm" onClick={()=>exportCoverLetter(false)}><Download className="h-4 w-4 mr-1"/> Download</Button>
                  </div>
                </CardHeader>
                <CardContent><div ref={coverRef} className="p-6 whitespace-pre-wrap">{aiCover || "Use Preview to generate cover letter, or paste content here."}</div></CardContent>
              </Card>
            </TabsContent>

            {/* Audit details */}
            <TabsContent value="keywords" className="mt-4">
              <Card className="shadow-sm">
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2"><Filter className="h-4 w-4"/> Audit Details</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-sm text-slate-600">The score is a rough keyword overlap between the Job Description and your resume (or the AI preview if generated). It’s a guide, not a guarantee of ATS ranking.</div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </div>

      <div className="max-w-7xl mx-auto mt-6 text-xs text-slate-500">
        Uses a Netlify Function to convert .doc &lt;-&gt; .docx via CloudConvert. Set CLOUDCONVERT_API_KEY in Netlify settings.
      </div>
    </div>
  );
}

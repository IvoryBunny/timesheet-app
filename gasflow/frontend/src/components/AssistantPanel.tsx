import React, { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Loader2,
  Send,
  Sparkles,
} from "lucide-react";
import type { AssistantResponse, AssistantStep } from "../types";

interface AssistantPanelProps {
  enabled: boolean;
  isBusy: boolean;
  history: { role: "user" | "assistant"; text: string; steps?: AssistantStep[] }[];
  onSend: (message: string) => Promise<AssistantResponse | void>;
}

const EXAMPLE_PROMPTS = [
  "Expand MSP by 180 TJ/d from 2029 and compare against the base case",
  "Where is the main pipeline bottleneck in 2029 and how much demand is unserved?",
  "Increase Sydney demand by 15% in 2029 and 2030 and re-optimise",
];

const STAGE_BADGE: Record<AssistantStep["stage"], string> = {
  understanding: "bg-slate-100 text-slate-700",
  updating: "bg-sky-50 text-sky-700",
  optimising: "bg-teal-50 text-teal-700",
  comparing: "bg-amber-50 text-amber-700",
  complete: "bg-emerald-50 text-emerald-700",
  error: "bg-red-50 text-red-700",
};

export const AssistantPanel: React.FC<AssistantPanelProps> = ({
  enabled,
  isBusy,
  history,
  onSend,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isBusy || !enabled) return;
    setInput("");
    await onSend(trimmed);
  };

  return (
    <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-slate-50/70"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 text-[#0F172A]">
            <Sparkles className="h-4 w-4 text-teal-700" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-[#0F172A]">
                AI Market Analyst
              </span>
              {enabled ? (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                  Ready
                </span>
              ) : (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                  Disabled (no OPENAI_API_KEY)
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Ask to inspect bottlenecks, modify pipeline expansions or demand, re-solve via HiGHS, and compare against base.
            </p>
          </div>
        </div>
        {isOpen ? (
          <ChevronUp className="h-4 w-4 text-slate-500" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-500" />
        )}
      </button>

      {isOpen && (
        <div className="border-t border-slate-100 px-4 py-3">
          {!enabled ? (
            <div className="flex items-start gap-2.5 rounded-md border border-slate-200 bg-[#F8F7F4] p-3 text-xs text-slate-600">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
              <div>
                <p className="font-medium text-[#0F172A]">
                  Optional AI Assistant is inactive
                </p>
                <p className="mt-0.5">
                  Set <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px]">OPENAI_API_KEY</code> in{" "}
                  <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px]">gasflow/.env</code> and restart the backend to enable natural-language scenario editing and tool calling. All simulation features remain fully functional without it.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Quick prompt chips */}
              {history.length === 0 && (
                <div className="flex flex-wrap gap-2">
                  {EXAMPLE_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={isBusy}
                      onClick={() => onSend(prompt)}
                      className="rounded-md border border-slate-200 bg-[#FAF9F7] px-2.5 py-1.5 text-left text-xs text-slate-700 transition-colors hover:border-teal-600 hover:text-[#0F172A] disabled:opacity-50"
                    >
                      “{prompt}”
                    </button>
                  ))}
                </div>
              )}

              {/* Message history + visible execution steps */}
              {history.length > 0 && (
                <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
                  {history.map((item, idx) => (
                    <div
                      key={idx}
                      className={`rounded-md p-3 text-xs ${
                        item.role === "user"
                          ? "ml-8 bg-[#0F172A] text-white"
                          : "mr-4 border border-slate-200 bg-[#FAF9F7] text-[#0F172A]"
                      }`}
                    >
                      {item.steps && item.steps.length > 0 && (
                        <div className="mb-2.5 space-y-1.5 border-b border-slate-200/80 pb-2.5">
                          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                            <Cpu className="h-3 w-3" />
                            Execution Steps
                          </div>
                          {item.steps.map((step, sIdx) => (
                            <div key={sIdx} className="flex items-start gap-2">
                              <span
                                className={`mt-0.5 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${STAGE_BADGE[step.stage]}`}
                              >
                                {step.stage}
                              </span>
                              <div className="min-w-0 flex-1">
                                <span className="font-medium text-[#0F172A]">{step.title}:</span>{" "}
                                <span className="text-slate-600">{step.detail}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="whitespace-pre-wrap leading-relaxed">{item.text}</div>
                    </div>
                  ))}
                </div>
              )}

              {/* Input form */}
              <form onSubmit={handleSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  value={input}
                  disabled={isBusy}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask the analyst to expand MSP from 2029, adjust demand, or compare costs…"
                  className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 disabled:bg-slate-50"
                />
                <button
                  type="submit"
                  disabled={isBusy || !input.trim()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50"
                >
                  {isBusy ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Running…
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      Ask
                    </>
                  )}
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

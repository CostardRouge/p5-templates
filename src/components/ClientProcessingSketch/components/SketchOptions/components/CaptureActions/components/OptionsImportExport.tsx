"use client";

import React, { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, FileUp } from "lucide-react";
import { triggerDownload } from "@/lib/export/download";
import { SketchOptionInput } from "@/types/sketch.types";
import Toast from "@/components/Toast";
import clsx from "clsx";
import { HIDDEN_FILE_INPUT_CLASS } from "@/components/hiddenFileInput";

type OptionsMenuProps = {
  options: SketchOptionInput;
  name: string;
  persistedJobId?: string;
  jobStatus?: string;
  onImportInMemory?: (options: SketchOptionInput) => void;
  /** The bar's own icon-button class: these are two more of its icons. */
  buttonClassName?: string;
};

export default function OptionsImportExport({
  options,
  name,
  persistedJobId,
  jobStatus,
  onImportInMemory,
  buttonClassName,
}: OptionsMenuProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  const allowedStatuses = ["draft", "failed", "cancelled"];
  const canImport = !persistedJobId || (jobStatus && allowedStatuses.includes(jobStatus));

  const handleDownload = (e: React.MouseEvent) => {
    e.stopPropagation();

    const cleanOptions = JSON.parse(JSON.stringify(options));
    const blob = new Blob([JSON.stringify(cleanOptions, null, 2)], {
      type: "application/json",
    });

    const suffix = persistedJobId ? persistedJobId.slice(0, 8) : Date.now().toString();
    const filename = `${name}-options-${suffix}.json`;

    triggerDownload(blob, filename);
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    setImporting(true);

    try {
      const fileContent = await file.text();
      let importedOptions: SketchOptionInput;

      try {
        importedOptions = JSON.parse(fileContent);
      } catch (error) {
        throw new Error("Invalid JSON file");
      }

      if (!persistedJobId) {
        if (onImportInMemory) {
          onImportInMemory(importedOptions);
        }
      } else {
        const formData = new FormData();

        formData.append("file", file);

        const response = await fetch(`/api/options/import/${persistedJobId}`, {
          method: "POST",
          body: formData,
        });

        if (!response.ok) {
          const error = await response.json();

          throw new Error(error.error || "Import failed");
        }

        const result = await response.json();

        if (result.success) {
          if (onImportInMemory) {
            onImportInMemory(importedOptions);
          }
        } else {
          throw new Error("Failed to import options");
        }
      }
    } catch (error) {
      setToast({
        message: error instanceof Error ? error.message : "Failed to import options",
        type: "error",
      });
    } finally {
      setImporting(false);
      event.target.value = "";
    }
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        onChange={handleFileChange}
        className={HIDDEN_FILE_INPUT_CLASS}
      />

      <button
        type="button"
        onClick={handleDownload}
        title="Export settings to a JSON file"
        aria-label="Export settings to a JSON file"
        className={buttonClassName}
      >
        <Download className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        onClick={handleImportClick}
        disabled={importing}
        title="Import settings from a JSON file"
        aria-label="Import settings from a JSON file"
        className={clsx("disabled:opacity-50", buttonClassName, importing && "animate-pulse")}
      >
        <FileUp className="h-3.5 w-3.5" />
      </button>

      {/* On the body: the hosts are `glass`, and a backdrop filter makes a
          fixed child sit against the host instead of the window. */}
      {toast &&
        createPortal(<Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />, document.body)}
    </>
  );
}

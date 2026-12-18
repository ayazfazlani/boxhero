"use client";

import { useEffect, useRef, type ClipboardEvent } from "react";

const allowedTags = new Set([
  "A", "BLOCKQUOTE", "BR", "DIV", "EM", "I", "LI", "OL", "P", "STRONG", "U", "UL",
]);
const maxTextLength = 10_000;

function sanitizeEditorHtml(html: string): string {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  const cleanRoot = document.createElement("div");
  let remaining = maxTextLength;

  const copySafeNodes = (source: Node, target: Node) => {
    for (const child of Array.from(source.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = (child.textContent ?? "").slice(0, remaining);
        remaining -= text.length;
        if (text) target.appendChild(document.createTextNode(text));
        continue;
      }

      if (!(child instanceof HTMLElement)) continue;
      if (!allowedTags.has(child.tagName)) {
        copySafeNodes(child, target);
        continue;
      }

      const cleanElement = document.createElement(child.tagName.toLowerCase());
      if (child.tagName === "A") {
        const href = child.getAttribute("href")?.trim() ?? "";
        if (
          href.startsWith("/") && !href.startsWith("//") ||
          /^(https?:|mailto:)/i.test(href)
        ) {
          cleanElement.setAttribute("href", href);
        }
        const title = child.getAttribute("title");
        if (title) cleanElement.setAttribute("title", title);
        cleanElement.setAttribute("rel", "noopener noreferrer");
      }
      target.appendChild(cleanElement);
      copySafeNodes(child, cleanElement);
    }
  };

  copySafeNodes(parsed.body, cleanRoot);
  return cleanRoot.innerHTML;
}

type RichTextEditorProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
};

export function RichTextEditor({
  label,
  value,
  onChange,
  placeholder,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const safeHtml = sanitizeEditorHtml(value);
    if (editor.innerHTML !== safeHtml) editor.innerHTML = safeHtml;
  }, [value]);

  const commitEditorHtml = (editor: HTMLDivElement) => {
    const safeHtml = sanitizeEditorHtml(editor.innerHTML);
    if (editor.innerHTML !== safeHtml) editor.innerHTML = safeHtml;
    onChange(safeHtml);
  };

  const runCommand = (command: string) => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    document.execCommand(command);
    commitEditorHtml(editor);
  };

  const insertLink = () => {
    const editor = editorRef.current;
    if (!editor) return;
    const href = window.prompt("Enter a link URL (https://, http://, mailto:, or a site path):");
    if (!href?.trim()) return;
    editor.focus();
    document.execCommand("createLink", false, href.trim());
    commitEditorHtml(editor);
  };

  const insertPlainText = (event: ClipboardEvent<HTMLDivElement>) => {
    event.preventDefault();
    const text = event.clipboardData.getData("text/plain");
    const selection = window.getSelection();
    if (!selection?.rangeCount) return;
    const range = selection.getRangeAt(0);
    range.deleteContents();
    const lines = text.split(/\r?\n/);
    const fragment = document.createDocumentFragment();
    lines.forEach((line, index) => {
      if (index > 0) fragment.appendChild(document.createElement("br"));
      fragment.appendChild(document.createTextNode(line));
    });
    const lastNode = fragment.lastChild;
    range.insertNode(fragment);
    if (lastNode) {
      range.setStartAfter(lastNode);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
    }
    if (editorRef.current) commitEditorHtml(editorRef.current);
  };

  const toolbarButtons = [
    { label: "Bold", text: "B", command: "bold" },
    { label: "Italic", text: "I", command: "italic" },
    { label: "Underline", text: "U", command: "underline" },
    { label: "Bulleted list", text: "• List", command: "insertUnorderedList" },
    { label: "Numbered list", text: "1. List", command: "insertOrderedList" },
  ];

  return (
    <div className="saas-rich-text-field">
      <span>{label}</span>
      <div className="saas-rich-text-editor">
        <div className="saas-rich-text-toolbar" role="toolbar" aria-label={`${label} formatting`}>
          {toolbarButtons.map(({ label: buttonLabel, text, command }) => (
            <button
              key={command}
              type="button"
              aria-label={buttonLabel}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => runCommand(command)}
            >
              {text}
            </button>
          ))}
          <button
            type="button"
            aria-label="Insert link"
            onMouseDown={(event) => event.preventDefault()}
            onClick={insertLink}
          >
            Link
          </button>
        </div>
        <div
          ref={editorRef}
          className="saas-rich-text-content"
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-label={label}
          aria-multiline="true"
          data-placeholder={placeholder}
          onInput={(event) => commitEditorHtml(event.currentTarget)}
          onPaste={insertPlainText}
        />
      </div>
      <small>Formatting is supported; text is limited to 10,000 characters.</small>
    </div>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import {
  FilePlus2,
  FileStack,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  applyNoteTemplate,
  type NoteTemplate,
} from '../utils/templateUtils';

interface NoteTemplatesModalProps {
  isOpen: boolean;
  initialMode?: 'browse' | 'create';
  templates: NoteTemplate[];
  activeMarkdownTitle: string | null;
  activeMarkdownContent: string | null;
  onClose: () => void;
  onCreateNoteFromTemplate: (
    noteTitle: string,
    template: NoteTemplate
  ) => Promise<void>;
  onInsertTemplateIntoActive?: (content: string) => void;
  onSaveCustomTemplate: (name: string, content: string) => Promise<string>;
  onDeleteCustomTemplate: (path: string) => Promise<void>;
}

export const NoteTemplatesModal: React.FC<NoteTemplatesModalProps> = ({
  isOpen,
  initialMode = 'browse',
  templates,
  activeMarkdownTitle,
  activeMarkdownContent,
  onClose,
  onCreateNoteFromTemplate,
  onInsertTemplateIntoActive,
  onSaveCustomTemplate,
  onDeleteCustomTemplate,
}) => {
  const [view, setView] = useState<'browse' | 'create'>(initialMode);
  const [selectedId, setSelectedId] = useState<string>(
    templates[1]?.id || templates[0]?.id || ''
  );
  const [noteTitle, setNoteTitle] = useState('');
  const [templateName, setTemplateName] = useState('');
  const [templateBody, setTemplateBody] = useState(
    '# {{title}}\n\n**Tarih:** {{date}}\n\n## Bölümler\n- \n'
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setView(initialMode);
    setError(null);
    if (initialMode === 'create' && activeMarkdownTitle && activeMarkdownContent) {
      setTemplateName(`${activeMarkdownTitle} Şablonu`);
      setTemplateBody(activeMarkdownContent);
    }
  }, [activeMarkdownContent, activeMarkdownTitle, initialMode, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    if (!templates.some((t) => t.id === selectedId)) {
      setSelectedId(templates[0]?.id || '');
    }
  }, [isOpen, selectedId, templates]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedId) ?? templates[0] ?? null,
    [selectedId, templates]
  );

  if (!isOpen) return null;

  const handleCreateFromSelected = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTemplate) return;
    const cleanTitle = noteTitle.trim() || selectedTemplate.name;
    try {
      setIsSubmitting(true);
      setError(null);
      await onCreateNoteFromTemplate(cleanTitle, selectedTemplate);
      setNoteTitle('');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Şablondan not oluşturulamadı.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = templateName.trim();
    if (!cleanName) {
      setError('Lütfen şablon için bir ad girin.');
      return;
    }
    if (!templateBody.trim()) {
      setError('Şablon içeriği boş olamaz.');
      return;
    }
    try {
      setIsSubmitting(true);
      setError(null);
      const savedPath = await onSaveCustomTemplate(cleanName, templateBody);
      setSelectedId(`custom:${savedPath}`);
      setTemplateName('');
      setView('browse');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Şablon kaydedilemedi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const startNewTemplate = (prefillFromActive = false) => {
    setError(null);
    if (prefillFromActive && activeMarkdownTitle && activeMarkdownContent) {
      setTemplateName(`${activeMarkdownTitle} Şablonu`);
      setTemplateBody(activeMarkdownContent);
    } else {
      setTemplateName('');
      setTemplateBody('# {{title}}\n\n**Tarih:** {{date}}\n\n## Başlık\n- \n');
    }
    setView('create');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="note-templates-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white text-zinc-900 shadow-2xl dark:border-zinc-800 dark:bg-[#191A1F] dark:text-zinc-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
          <div className="flex items-center gap-2.5">
            <FileStack className="h-4 w-4 text-indigo-500" />
            <h2 id="note-templates-modal-title" className="text-sm font-semibold">
              Not Şablonları
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Şablon görünümü"
              className="flex items-center rounded-lg bg-zinc-100 p-0.5 dark:bg-[#121317]"
            >
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setView('browse');
                }}
                aria-pressed={view === 'browse'}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  view === 'browse'
                    ? 'bg-white text-zinc-900 shadow-xs dark:bg-[#23252D] dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                Şablon Kullan
              </button>
              <button
                type="button"
                onClick={() => startNewTemplate(false)}
                aria-pressed={view === 'create'}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  view === 'create'
                    ? 'bg-white text-zinc-900 shadow-xs dark:bg-[#23252D] dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                <Plus className="h-3 w-3" />
                <span>Yeni Şablon Oluştur</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Şablon penceresini kapat"
              className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-zinc-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {view === 'browse' ? (
          <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-zinc-200 md:grid-cols-[240px_1fr] md:divide-x md:divide-y-0 dark:divide-zinc-800">
            {/* Left Template List */}
            <div className="overflow-y-auto p-2.5 space-y-1 bg-[#F8F9FA] dark:bg-[#141519]">
              {templates.map((tpl) => {
                const isSelected = selectedTemplate?.id === tpl.id;
                return (
                  <div
                    key={tpl.id}
                    className={`group flex items-center justify-between gap-1 rounded-lg transition-colors ${
                      isSelected
                        ? 'bg-indigo-500/12 text-indigo-700 dark:bg-indigo-500/18 dark:text-indigo-200'
                        : 'text-zinc-700 hover:bg-zinc-200/60 dark:text-zinc-300 dark:hover:bg-white/5'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(tpl.id)}
                      className="min-w-0 flex-1 px-2.5 py-2 text-left"
                    >
                      <div className="truncate text-xs font-semibold">
                        {tpl.name}
                      </div>
                      <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                        {tpl.isBuiltIn ? 'Hazır şablon' : 'Özel şablon'}
                      </div>
                    </button>
                    {!tpl.isBuiltIn && tpl.path && (
                      <button
                        type="button"
                        onClick={() => onDeleteCustomTemplate(tpl.path!)}
                        aria-label={`${tpl.name} şablonunu sil`}
                        title="Şablonu Sil"
                        className="mr-1.5 rounded p-1 text-zinc-400 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}

              {activeMarkdownTitle && activeMarkdownContent !== null && (
                <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => startNewTemplate(true)}
                    className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-indigo-600 transition-colors hover:bg-indigo-500/10 dark:text-indigo-400"
                  >
                    <Save className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Aktif Notu Şablon Yap</span>
                  </button>
                </div>
              )}
            </div>

            {/* Right Preview + Apply Form */}
            {selectedTemplate && (
              <form
                onSubmit={handleCreateFromSelected}
                className="flex min-h-0 flex-col justify-between p-5"
              >
                <div className="min-h-0 flex-1 flex flex-col">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {selectedTemplate.name}
                    </h3>
                    <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                      {selectedTemplate.isBuiltIn
                        ? 'Yerleşik'
                        : selectedTemplate.path}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    {selectedTemplate.description}
                  </p>

                  <pre className="mt-3 max-h-56 flex-1 overflow-y-auto rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 font-mono text-xs leading-relaxed text-zinc-700 whitespace-pre-wrap dark:border-zinc-800 dark:bg-[#121317] dark:text-zinc-300">
                    {selectedTemplate.content}
                  </pre>

                  <div className="mt-4">
                    <label
                      htmlFor="template-new-note-title"
                      className="mb-1 block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                    >
                      Yeni Not Başlığı
                    </label>
                    <input
                      id="template-new-note-title"
                      type="text"
                      value={noteTitle}
                      onChange={(e) => setNoteTitle(e.target.value)}
                      placeholder={`Örn: ${selectedTemplate.name} (${new Date().toLocaleDateString('tr-TR')})`}
                      className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-zinc-800 dark:bg-[#121317] dark:text-zinc-100 dark:placeholder:text-zinc-500"
                    />
                  </div>
                </div>

                {error && (
                  <p role="alert" className="mt-2 text-xs text-rose-600 dark:text-rose-400">
                    {error}
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-zinc-200 pt-3.5 dark:border-zinc-800">
                  {activeMarkdownTitle && onInsertTemplateIntoActive && (
                    <button
                      type="button"
                      onClick={() => {
                        const applied = applyNoteTemplate(
                          selectedTemplate.content,
                          { title: activeMarkdownTitle }
                        );
                        onInsertTemplateIntoActive(applied);
                        onClose();
                      }}
                      className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-[#23252D] dark:text-zinc-200 dark:hover:bg-[#2C2F3A] whitespace-nowrap"
                    >
                      Aktif Nota Ekle
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-500 disabled:opacity-50 whitespace-nowrap"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" />
                    <span>
                      {isSubmitting ? 'Oluşturuluyor...' : 'Şablondan Not Oluştur'}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : (
          /* Create New Custom Template View */
          <form onSubmit={handleSaveTemplate} className="flex flex-1 flex-col p-5 space-y-3.5">
            <div>
              <label
                htmlFor="custom-template-name"
                className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Şablon Adı
              </label>
              <input
                id="custom-template-name"
                type="text"
                autoFocus
                value={templateName}
                onChange={(e) => {
                  setTemplateName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Örn: Haftalık Değerlendirme, Ders Notu..."
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none dark:border-zinc-800 dark:bg-[#121317] dark:text-zinc-100 dark:placeholder:text-zinc-500"
              />
            </div>

            <div className="flex-1 flex flex-col">
              <div className="mb-1 flex items-center justify-between gap-2">
                <label
                  htmlFor="custom-template-body"
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Şablon İçeriği (Markdown)
                </label>
                <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                  Değişkenler: <code className="font-mono">{'{{title}}'}</code> ·{' '}
                  <code className="font-mono">{'{{date}}'}</code> ·{' '}
                  <code className="font-mono">{'{{time}}'}</code>
                </span>
              </div>
              <textarea
                id="custom-template-body"
                rows={10}
                value={templateBody}
                onChange={(e) => {
                  setTemplateBody(e.target.value);
                  if (error) setError(null);
                }}
                spellCheck={false}
                className="w-full flex-1 resize-none rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 font-mono text-[13px] leading-relaxed text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-800 dark:bg-[#121317] dark:text-zinc-100"
              />
            </div>

            {error && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                {error}
              </p>
            )}

            <div className="flex items-center justify-between gap-2 border-t border-zinc-200 pt-3.5 dark:border-zinc-800">
              <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                Yerel <code className="font-mono">Şablonlar/</code> klasöründe .md olarak saklanır
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setView('browse')}
                  className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-[#23252D] dark:text-zinc-200 dark:hover:bg-[#2C2F3A]"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-500 disabled:opacity-50 whitespace-nowrap"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{isSubmitting ? 'Kaydediliyor...' : 'Şablonu Kaydet'}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

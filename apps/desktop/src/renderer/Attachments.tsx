import { useState, useEffect, useRef, type ReactNode } from 'react';
import {
  ArrowUp,
  Plus,
  X,
  Download,
  FileText,
  Film,
  Music,
  FileArchive,
  File,
  LoaderCircle,
} from 'lucide-react';
import { chunkSize, type Attachment } from '../shared/attachments';
import type { Pipeline } from '../shared/model';
import type { Edit } from '../shared/graph';
import { useText, useLabels } from './language';
import './attachments.css';

function size(bytes: number) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1048576) return Math.ceil(bytes / 1024) + ' KB';
  if (bytes < 1073741824) return (bytes / 1048576).toFixed(1) + ' MB';
  return (bytes / 1073741824).toFixed(2) + ' GB';
}
const source = (file: Attachment) =>
  `canvas-file://local/${file.id}?type=${encodeURIComponent(file.type)}`;
function Mark({ file }: { file: Attachment }) {
  const [broken, fail] = useState(false);
  if (!broken && /^image\/(png|jpeg|gif|webp|avif)$/.test(file.type))
    return <img alt="" src={source(file)} onError={() => fail(true)} />;
  const Icon = file.type.startsWith('video/')
    ? Film
    : file.type.startsWith('audio/')
      ? Music
      : /\.(zip|7z|tar|gz|rar)$/i.test(file.name)
        ? FileArchive
        : /\.(docx?|pptx?|xlsx?|pdf|md|txt|csv)$/i.test(file.name)
          ? FileText
          : File;
  return <Icon size={20} />;
}
function Preview({ file, close }: { file: Attachment; close: () => void }) {
  const t = useText();
  const ref = useRef<HTMLDialogElement>(null);
  const [error, fail] = useState(false);
  const [broken, unsupported] = useState(false);
  useEffect(() => {
    ref.current!.showModal();
  }, []);
  const media = { src: source(file), onError: () => unsupported(true) };
  return (
    <dialog ref={ref} className="filePreview" onCancel={close} aria-label={file.name}>
      <div className="row">
        <strong className="clip" title={file.name}>
          {file.name}
        </strong>
        <i />
        <span>{size(file.size)}</span>
        <button title={t('关闭', 'Close')} onClick={close}>
          <X />
        </button>
      </div>
      {!broken && file.type.startsWith('image/') ? (
        <img {...media} alt={file.name} />
      ) : !broken && file.type.startsWith('video/') ? (
        <video {...media} controls />
      ) : !broken && file.type.startsWith('audio/') ? (
        <audio {...media} controls />
      ) : (
        <p>{t('此文件暂不支持预览，可另存到本机查看。', 'Save a copy to view this file.')}</p>
      )}
      <div className="row">
        {error && (
          <span role="alert">{t('文件不可用或保存失败', 'File unavailable or save failed')}</span>
        )}
        <i />
        <button onClick={() => window.studio.exportFile(file).catch(() => fail(true))}>
          <Download />
          {t('另存为', 'Save as')}
        </button>
      </div>
    </dialog>
  );
}
export function FileStrip({
  files,
  remove,
}: {
  files?: Attachment[];
  remove?: (id: string) => void;
}) {
  const t = useText();
  const [preview, show] = useState<Attachment>();
  if (!files?.length) return null;
  return (
    <>
      <div className="fileStrip" aria-label={t('附件', 'Attachments')}>
        {files.map((file) => (
          <div key={file.id} className="fileChip">
            <button title={file.name} onClick={() => show(file)}>
              <Mark file={file} />
              <span>
                <b className="clip">{file.name}</b>
                <span>{size(file.size)}</span>
              </span>
            </button>
            {remove && (
              <button title={t('移除 ', 'Remove ') + file.name} onClick={() => remove(file.id)}>
                <X size={14} />
              </button>
            )}
          </div>
        ))}
      </div>
      {preview && <Preview file={preview} close={() => show(undefined)} />}
    </>
  );
}
async function importFile(file: File, progress: (n: number) => void) {
  const api = window.studio;
  const item = await api.beginFile({ name: file.name, size: file.size, type: file.type });
  try {
    for (let offset = 0; offset < file.size; offset += chunkSize) {
      const bytes = await file.slice(offset, offset + chunkSize).arrayBuffer();
      await api.appendFile(item.id, new Uint8Array(bytes));
      progress(Math.floor((100 * (offset + bytes.byteLength)) / file.size));
    }
    await api.finishFile(item.id, true);
    return item;
  } catch (error) {
    await api.finishFile(item.id, false).catch(() => {});
    throw error;
  }
}
export function Composer({
  flow,
  edit,
  busy,
  submit,
  children,
}: {
  flow: Pipeline;
  edit: Edit;
  busy: boolean;
  submit: () => void;
  children: ReactNode;
}) {
  const t = useText();
  const tr = useLabels();
  const picker = useRef<HTMLInputElement>(null);
  const [over, drag] = useState(false);
  const [pending, set] = useState(0);
  const [progress, update] = useState('');
  const [failed, warn] = useState('');
  async function add(list: FileList) {
    const incoming = Array.from(list);
    if (!incoming.length) return;
    set((n) => n + 1);
    warn('');
    try {
      for (const file of incoming) {
        update(file.name);
        try {
          const item = await importFile(file, (n) => update(file.name + '  ' + n + '%'));
          edit((d) => {
            (d.attachments ??= []).push(item);
          });
        } catch {
          warn(t('无法添加 ', 'Could not attach ') + file.name);
        }
      }
    } finally {
      set((n) => n - 1);
    }
  }
  return (
    <div
      className={'composer glass' + (over ? ' dropping' : '')}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          drag(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) drag(false);
      }}
      onDrop={(e) => {
        drag(false);
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          void add(e.dataTransfer.files);
        }
      }}
      onPaste={(e) => {
        if (e.clipboardData.files.length) {
          e.preventDefault();
          void add(e.clipboardData.files);
        }
      }}
    >
      <input
        ref={picker}
        hidden
        type="file"
        multiple
        onChange={(e) => {
          if (e.target.files) void add(e.target.files);
          e.target.value = '';
        }}
      />
      <FileStrip
        files={flow.attachments}
        remove={(id) =>
          edit((d) => {
            d.attachments = d.attachments?.filter((a) => a.id !== id);
          })
        }
      />
      {failed && (
        <button role="alert" onClick={() => warn('')}>
          {failed}
          <X size={14} />
        </button>
      )}
      <textarea
        aria-label={tr('全局任务')}
        placeholder={tr('输入全局任务')}
        value={flow.task}
        onChange={(e) => {
          const value = e.target.value;
          edit((d) => {
            d.task = value;
          });
        }}
      />
      <small className="row">
        <button
          className="attachFile"
          title={t('添加附件', 'Attach files')}
          aria-label={t('添加附件', 'Attach files')}
          onClick={() => picker.current?.click()}
        >
          <Plus size={20} />
        </button>
        {pending > 0 ? (
          <span className="clip" role="status">
            {progress}
          </span>
        ) : null}
        <i />
        {children}
        <button
          title={tr('提交模拟任务')}
          disabled={busy || pending > 0}
          className="send"
          onClick={submit}
        >
          {pending ? <LoaderCircle /> : <ArrowUp />}
        </button>
      </small>
      {over && <div className="fileDrop">{t('松开以添加附件', 'Drop to attach')}</div>}
    </div>
  );
}

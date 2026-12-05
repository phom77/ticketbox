import { Download, FileText, UploadCloud } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { BatchLog } from '../../api/admin';
import { Button, Card } from '../../components/ui';
import { translate } from '../../i18n';
import { BatchSnapshot } from './BatchSnapshot';
import type { useGuestCsvUpload } from './useGuestCsvUpload';

/** The CSV upload form beside the progress of the latest batch. */
export function GuestUploadPanel({
  performanceId,
  upload,
  latestBatch,
  openDetail,
}: {
  performanceId: string;
  upload: ReturnType<typeof useGuestCsvUpload>;
  latestBatch: BatchLog | null;
  openDetail: (log: BatchLog) => void;
}) {
  const { t } = useTranslation();
  const { file, uploading, fileInputRef, chooseFile } = upload;
  return (
    <div className="guest-import-grid">
      <Card
        title={translate('admin:adminGuestImportsPage_taiDanhSachMoi')}
        description={t('event-content:guestsUploadHelp')}
        headingLevel={3}
        className="guest-upload-card"
      >
        <form
          className="guest-upload-form"
          onSubmit={(event) => void upload.submitUpload(event, performanceId)}
        >
          <label className={`guest-dropzone ${file ? 'has-file' : ''}`}>
            <FileText aria-hidden="true" size={24} />
            <span>{file ? file.name : translate('admin:adminGuestImportsPage_chonFileCsv')}</span>
            <small>
              {file
                ? `${(file.size / 1024).toFixed(1)} KB`
                : translate('admin:adminGuestImportsPage_toiDa10Mb')}
            </small>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => chooseFile(event.target.files?.[0] ?? null)}
              disabled={uploading}
            />
          </label>
          <div className="guest-upload-actions">
            <Button
              type="submit"
              variant="primary"
              icon={<UploadCloud aria-hidden size={16} />}
              loading={uploading}
              disabled={!file || uploading}
            >
              {uploading
                ? translate('admin:adminGuestImportsPage_dangGuiFile')
                : translate('admin:adminGuestImportsPage_duaVaoHangCho')}
            </Button>
            <a className="guest-template-link" href="/templates/guest-list-template.csv" download>
              <Download aria-hidden size={16} />
              {t('event-content:guestsTemplate')}
            </a>
          </div>
        </form>
      </Card>
      <Card
        title={translate('admin:adminGuestImportsPage_trangThaiXuLy')}
        headingLevel={3}
        className="guest-latest-card"
      >
        {latestBatch ? (
          <BatchSnapshot log={latestBatch} onOpen={() => openDetail(latestBatch)} />
        ) : (
          <p>{translate('admin:adminGuestImportsPage_batchVuaTaiLenSeXuatHien')}</p>
        )}
      </Card>
    </div>
  );
}

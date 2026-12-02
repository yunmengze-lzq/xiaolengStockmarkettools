import type React from 'react';
import { useState } from 'react';
import type { ReportLanguage } from '../../types/analysis';
import { Drawer } from '../common/Drawer';
import { ReportMarkdownPanel } from './ReportMarkdownPanel';

export interface ReportMarkdownProps {
  recordId: number;
  stockName: string;
  stockCode: string;
  onClose: () => void;
  reportLanguage?: ReportLanguage;
}

/**
 * Compatibility wrapper for direct ReportMarkdown usage.
 * HomePage uses ReportMarkdownDrawer to lazy-load the panel.
 */
export const ReportMarkdown: React.FC<ReportMarkdownProps> = ({
  recordId,
  stockName,
  stockCode,
  onClose,
  reportLanguage = 'zh',
}) => {

  const [open, setOpen] = useState(true);
  function dismiss() {
    setOpen(false);
    onClose();
  }

  return (
    <Drawer
      isOpen={open}
      onClose={dismiss}
      width="max-w-3xl"
      zIndex={100}
      contentClassName="p-3 sm:p-6"
      backdropClassName="bg-background/56"
    >
      <ReportMarkdownPanel
        recordId={recordId}
        stockName={stockName}
        stockCode={stockCode}
        reportLanguage={reportLanguage}
        onRequestClose={dismiss}
      />
    </Drawer>
  );
};

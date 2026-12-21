import { useState, useEffect } from 'react';
import { Calendar } from 'lucide-react';
import BottomSheet from './BottomSheet';
import { Button } from '../../ds/components/Button';

// Helper to get YYYY-MM from a Date
const getMonthString = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

export default function PeriodSheet({ isOpen, onClose, period, onPeriodChange }) {
  const [selectedPeriod, setSelectedPeriod] = useState(period);
  const [pickerDate, setPickerDate] = useState(new Date());

  // Initialize the picker date based on selected period
  useEffect(() => {
    if (isOpen) {
      setSelectedPeriod(period);
      const now = new Date();
      if (period === 'this_month' || period === 'this_year' || period === 'all_time') {
        setPickerDate(now);
      } else if (period === 'last_month') {
        setPickerDate(new Date(now.getFullYear(), now.getMonth() - 1, 1));
      } else if (period.match(/^\d{4}-\d{2}$/)) {
        const [y, m] = period.split('-');
        setPickerDate(new Date(parseInt(y), parseInt(m) - 1, 1));
      } else if (period.match(/^\d{4}$/)) {
        setPickerDate(new Date(parseInt(period), 0, 1));
      }
    }
  }, [isOpen, period]);

  const handleApply = () => {
    onPeriodChange(selectedPeriod);
    onClose();
  };

  const shiftMonth = (delta) => {
    const d = new Date(pickerDate);
    d.setMonth(d.getMonth() + delta);
    setPickerDate(d);
    setSelectedPeriod(getMonthString(d));
  };

  const shiftYear = (delta) => {
    const d = new Date(pickerDate);
    d.setFullYear(d.getFullYear() + delta);
    setPickerDate(d);
    setSelectedPeriod(d.getFullYear().toString());
  };

  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title="Select period">
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-sm)', marginBottom: 'var(--space-lg)' }}>
        <Button
          variant={selectedPeriod === 'this_month' ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => { setSelectedPeriod('this_month'); setPickerDate(new Date()); }}
        >
          This month
        </Button>
        <Button
          variant={selectedPeriod === 'last_month' ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => { setSelectedPeriod('last_month'); setPickerDate(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1)); }}
        >
          Last month
        </Button>
        {/* Previously only Dashboard supported these two — Insights and the ledger had
            no case for them and silently showed "everything ever" if reached some other
            way. Now that every view shares lib/period, offering them here is safe. */}
        <Button
          variant={selectedPeriod === 'last_3_months' ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => { setSelectedPeriod('last_3_months'); setPickerDate(new Date()); }}
        >
          Last 3 months
        </Button>
        <Button
          variant={selectedPeriod === 'last_6_months' ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => { setSelectedPeriod('last_6_months'); setPickerDate(new Date()); }}
        >
          Last 6 months
        </Button>
        <Button
          variant={selectedPeriod === 'this_year' ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => { setSelectedPeriod('this_year'); setPickerDate(new Date()); }}
        >
          This year
        </Button>
        <Button
          variant={selectedPeriod === 'all_time' ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => { setSelectedPeriod('all_time'); setPickerDate(new Date()); }}
        >
          All time
        </Button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)', marginBottom: 'var(--space-xl)' }}>
        
        {/* Month Picker */}
        <div className="wiw-well" style={{ 
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', 
          padding: 'var(--space-sm)', border: '1px solid var(--color-border)', 
          borderRadius: 'var(--radius-sm)', 
          backgroundColor: selectedPeriod === getMonthString(pickerDate) ? 'var(--color-surface-2)' : 'transparent'
        }}>
          <button type="button" className="wiw-key" aria-label="Previous month" onClick={() => shiftMonth(-1)} style={{ background: 'var(--color-surface)', border: 'none', borderRadius: 'var(--radius-sm)', minWidth: '36px', minHeight: '32px', color: 'var(--color-ink)', cursor: 'pointer', padding: '0 8px' }}>&lt;</button>
          <span 
            style={{ fontWeight: 'var(--weight-medium)', cursor: 'pointer', flex: 1, textAlign: 'center' }}
            onClick={() => setSelectedPeriod(getMonthString(pickerDate))}
          >
            {pickerDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
          </span>
          <button type="button" className="wiw-key" aria-label="Next month" onClick={() => shiftMonth(1)} style={{ background: 'var(--color-surface)', border: 'none', borderRadius: 'var(--radius-sm)', minWidth: '36px', minHeight: '32px', color: 'var(--color-ink)', cursor: 'pointer', padding: '0 8px' }}>&gt;</button>
        </div>

        {/* Year Picker */}
        <div className="wiw-well" style={{ 
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', 
          padding: 'var(--space-sm)', border: '1px solid var(--color-border)', 
          borderRadius: 'var(--radius-sm)',
          backgroundColor: selectedPeriod === pickerDate.getFullYear().toString() ? 'var(--color-surface-2)' : 'transparent'
        }}>
          <button type="button" className="wiw-key" aria-label="Previous year" onClick={() => shiftYear(-1)} style={{ background: 'var(--color-surface)', border: 'none', borderRadius: 'var(--radius-sm)', minWidth: '36px', minHeight: '32px', color: 'var(--color-ink)', cursor: 'pointer', padding: '0 8px' }}>&lt;</button>
          <div 
            style={{ display: 'flex', gap: '8px', alignItems: 'center', cursor: 'pointer', flex: 1, justifyContent: 'center' }}
            onClick={() => setSelectedPeriod(pickerDate.getFullYear().toString())}
          >
            <Calendar size={16} />
            <span style={{ fontWeight: 'var(--weight-medium)' }}>{pickerDate.getFullYear()}</span>
          </div>
          <button type="button" className="wiw-key" aria-label="Next year" onClick={() => shiftYear(1)} style={{ background: 'var(--color-surface)', border: 'none', borderRadius: 'var(--radius-sm)', minWidth: '36px', minHeight: '32px', color: 'var(--color-ink)', cursor: 'pointer', padding: '0 8px' }}>&gt;</button>
        </div>
      </div>

      <Button variant="primary" style={{ width: '100%' }} onClick={handleApply}>Done</Button>
    </BottomSheet>
  );
}

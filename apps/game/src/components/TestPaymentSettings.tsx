import { useState } from 'react';
import { clearTestPayments, getTestOutcome, setTestOutcome, TEST_OUTCOMES } from '../pay';
import type { TestOutcome } from '../pay/types';

export function TestPaymentSettings() {
  const [outcome, setOutcome] = useState(getTestOutcome);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  return <div className="shop-settings">
    <h3>시험 결제</h3>
    <label>다음 시험 결과 <select value={outcome} onChange={e => {
      const next = e.target.value as TestOutcome;
      setTestOutcome(next);
      setOutcome(next);
    }}>{TEST_OUTCOMES.map(option => <option value={option.id} key={option.id}>{option.label}</option>)}</select></label>
    {confirm ? <>
      <p>시험으로 받은 기금과 패키지 기록을 지웁니다. 이미 받은 보급권과 재료는 남습니다.</p>
      <div className="shop-actions"><button className="btn" disabled={busy} data-back="step" onClick={() => setConfirm(false)}>취소</button>
        <button className="btn" disabled={busy} onClick={async () => {
          setBusy(true);
          try {
            setMessage(await clearTestPayments() ? '시험 구매 기록을 지웠습니다.' : '기록을 지울 수 없습니다.');
          } catch { setMessage('기록을 지울 수 없습니다.'); }
          finally { setBusy(false); setConfirm(false); setOutcome(getTestOutcome()); }
        }}>지우기</button></div>
    </> : <button className="btn" onClick={() => { setConfirm(true); setMessage(''); }}>시험 구매 지우기</button>}
    {message && <p role="status">{message}</p>}
  </div>;
}

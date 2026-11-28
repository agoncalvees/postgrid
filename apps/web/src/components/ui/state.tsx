import { AlertTriangle, CheckCircle2, Info, Loader2, Lock } from 'lucide-react'
import type { ReactNode } from 'react'
import { feedback } from '@/i18n/feedback'
import { Button } from './button'

export function Loading({ children }: { children: ReactNode }) {
  return <p className="state" role="status"><Loader2 className="state-spin" size={16} aria-hidden="true" />{children}</p>
}

export function Failure({ message, retry, children }: { message: string; retry?: () => void; children?: ReactNode }) {
  return <div className="state state-error" role="alert">
    <AlertTriangle size={16} aria-hidden="true" /><span>{message}</span>{children}
    {retry && <Button variant="outline" onClick={retry}>{feedback.retry}</Button>}
  </div>
}

export function Success({ children }: { children: ReactNode }) {
  return <p className="state state-success" role="status"><CheckCircle2 size={16} aria-hidden="true" />{children}</p>
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="state"><Info size={16} aria-hidden="true" />{children}</p>
}

export function ReadOnlyNotice() {
  return <p className="state state-info" role="note"><Lock size={16} aria-hidden="true" />
    <span><strong>{feedback.readOnly.title}.</strong> {feedback.readOnly.body}</span></p>
}

import { AlertTriangle, CheckCircle, InfoCircle, Loading02, Lock01 } from '@untitledui/icons'
import type { ReactNode } from 'react'
import { Button } from '@/components/base/buttons/button'
import { feedback } from '@/i18n/feedback'

export function Loading({ children }: { children: ReactNode }) {
  return <p className="state" role="status"><Loading02 className="state-spin size-4" aria-hidden="true" />{children}</p>
}

export function Failure({ message, retry, children }: { message: string; retry?: () => void; children?: ReactNode }) {
  return <div className="state state-error" role="alert">
    <AlertTriangle className="size-4" aria-hidden="true" /><span>{message}</span>{children}
    {retry && <Button color="secondary" size="sm" className="ml-auto" onPress={retry}>{feedback.retry}</Button>}
  </div>
}

export function Success({ children }: { children: ReactNode }) {
  return <p className="state state-success" role="status"><CheckCircle className="size-4" aria-hidden="true" />{children}</p>
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="state"><InfoCircle className="size-4" aria-hidden="true" />{children}</p>
}

export function ReadOnlyNotice() {
  return <p className="state state-info" role="note"><Lock01 className="size-4" aria-hidden="true" />
    <span><strong>{feedback.readOnly.title}.</strong> {feedback.readOnly.body}</span></p>
}

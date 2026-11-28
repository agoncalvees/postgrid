'use client'

import type { FC, ReactNode } from 'react'
import { Heading as AriaHeading } from 'react-aria-components'
import { Dialog, Modal, ModalOverlay } from '@/components/application/modals/modal'
import { CloseButton } from '@/components/base/buttons/close-button'
import { FeaturedIcon } from '@/components/foundations/featured-icon/featured-icon'
import { redesignCopy } from './copy'

/** Modal controlado para formulários administrativos, montado sobre o Modal oficial. */
export function FormModal({ isOpen, onOpenChange, title, description, icon, destructive = false, children }: {
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: ReactNode
  icon?: FC<{ className?: string }>
  destructive?: boolean
  children: ReactNode
}) {
  return <ModalOverlay isOpen={isOpen} onOpenChange={onOpenChange} isDismissable className="bg-overlay/55 duration-200 backdrop-blur-none motion-reduce:animate-none">
    <Modal className="duration-200 motion-reduce:animate-none sm:max-w-120">
      <Dialog>
        <div className="relative w-full p-4 pt-5 sm:p-6">
          <CloseButton label={redesignCopy.dialog.close} className="absolute top-3 right-3" size="md" />
          <div className="flex flex-col gap-4 pr-8">
            {icon && <FeaturedIcon icon={icon} color={destructive ? 'error' : 'gray'} theme="modern" size="lg" />}
            <div className="flex flex-col gap-1">
              <AriaHeading slot="title" className="text-lg font-semibold text-primary">{title}</AriaHeading>
              {description && <div className="text-sm text-tertiary">{description}</div>}
            </div>
          </div>
          <div className="mt-5">{children}</div>
        </div>
      </Dialog>
    </Modal>
  </ModalOverlay>
}

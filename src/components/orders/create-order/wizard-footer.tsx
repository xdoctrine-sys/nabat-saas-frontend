import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"

export interface WizardFooterProps {
  currentStep: number
  totalSteps: number
  canProceed: boolean
  onCancel: () => void
  onBack: () => void
  onNext: () => void
}

export function WizardFooter({
  currentStep,
  totalSteps,
  canProceed,
  onCancel,
  onBack,
  onNext,
}: WizardFooterProps) {
  const isFirst = currentStep <= 1
  const isLast = currentStep >= totalSteps
  return (
    <div className="flex shrink-0 items-center justify-between gap-3 border-t bg-background px-4 py-3">
      <div>
        {!isFirst ? (
          <Button
            type="button"
            variant="ghost"
            onClick={onBack}
            className="gap-1"
          >
            <ChevronLeft className="h-4 w-4" />
            Back
          </Button>
        ) : (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          disabled={!canProceed || isLast}
          onClick={onNext}
          className="gap-1"
        >
          {isLast ? "Next" : "Next"}
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}

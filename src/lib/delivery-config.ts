import type { Delivery, DeliveryCurrentUser } from "./delivery-permissions"
import {
  canTakeDelivery,
  canStartDelivery,
  canMarkArrived,
  canCompleteDelivery,
  canFailDelivery,
  canRescheduleDelivery,
  canAssignDriver,
} from "./delivery-permissions"

export const DELIVERY_CONFIG = {
  requireDeliveryProof: false,
}

export type DeliveryNextActionId =
  | "take"
  | "assign"
  | "start"
  | "arrived"
  | "complete"
  | "reschedule"
  | "none"

export interface DeliveryNextAction {
  id: DeliveryNextActionId
  label: string
  description?: string
  primary: boolean
  variant?: "default" | "secondary" | "destructive" | "outline"
}

export interface DeliverySecondaryAction {
  id: "failed" | "reschedule"
  label: string
  variant?: "default" | "secondary" | "destructive" | "outline"
}

export function getPrimaryNextAction(
  delivery: Delivery,
  currentUser: DeliveryCurrentUser | null
): DeliveryNextAction {
  if (!currentUser) return { id: "none", label: "No action", primary: false }
  const status = delivery.status

  if (status === "delivered") {
    return {
      id: "none",
      label: "Delivery Completed",
      description: "This delivery has already been delivered.",
      primary: false,
    }
  }

  if (status === "failed") {
    return {
      id: "reschedule",
      label: "Reschedule",
      description: "Customer not available or address issue — reschedule this delivery.",
      primary: true,
    }
  }

  if (canCompleteDelivery(delivery, currentUser)) {
    return {
      id: "complete",
      label: "Complete Delivery",
      description: "You arrived to the address. Add proof photos and confirm handoff.",
      primary: true,
    }
  }

  if (canMarkArrived(delivery, currentUser)) {
    return {
      id: "arrived",
      label: "Mark Arrived",
      description: "You have reached the customer location.",
      primary: true,
    }
  }

  if (canStartDelivery(delivery, currentUser)) {
    return {
      id: "start",
      label: "Start Delivery",
      description: "Leave the store and head to the customer.",
      primary: true,
    }
  }

  if (canTakeDelivery(delivery, currentUser)) {
    return {
      id: "take",
      label: "Take Delivery",
      description: "Accept this job and start your route.",
      primary: true,
    }
  }

  if (canAssignDriver(delivery, currentUser)) {
    return {
      id: "assign",
      label: "Assign Driver",
      description: "Route this delivery to an available driver.",
      primary: true,
    }
  }

  return { id: "none", label: "No action", primary: false }
}

export function getSecondaryActions(
  delivery: Delivery,
  currentUser: DeliveryCurrentUser | null
): DeliverySecondaryAction[] {
  if (!currentUser) return []
  const actions: DeliverySecondaryAction[] = []
  if (canFailDelivery(delivery, currentUser)) {
    actions.push({ id: "failed", label: "Failed", variant: "destructive" })
  }
  if (canRescheduleDelivery(delivery, currentUser)) {
    actions.push({ id: "reschedule", label: "Reschedule", variant: "outline" })
  }
  return actions
}

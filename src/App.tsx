import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom"
import { AuthProvider } from "@/hooks/AuthContext"
import { GuestRoute, ProtectedRoute } from "@/routes/RouteGuards"
import { LoginPage } from "@/pages/LoginPage"
import { HomePage } from "@/pages/HomePage"
import { AppLayout } from "@/layouts/AppLayout"
import { OrdersPage } from "@/pages/OrdersPage"
import { PreparationPage } from "@/pages/PreparationPage"
import { DeliveryPage } from "@/pages/DeliveryPage"
import { SettingsPage } from "@/pages/SettingsPage"
import { OrdersWorkspaceProvider } from "@/contexts/orders-workspace"

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route
            path="/login"
            element={
              <GuestRoute>
                <LoginPage />
              </GuestRoute>
            }
          />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <HomePage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/orders"
            element={
              <ProtectedRoute>
                <OrdersWorkspaceProvider>
                  <AppLayout>
                    <OrdersPage />
                  </AppLayout>
                </OrdersWorkspaceProvider>
              </ProtectedRoute>
            }
          />
          <Route
            path="/orders/:orderId"
            element={
              <ProtectedRoute>
                <OrdersWorkspaceProvider>
                  <AppLayout>
                    <OrdersPage />
                  </AppLayout>
                </OrdersWorkspaceProvider>
              </ProtectedRoute>
            }
          />
          <Route
            path="/preparation"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <PreparationPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/delivery"
            element={
              <ProtectedRoute>
                <OrdersWorkspaceProvider>
                  <AppLayout>
                    <DeliveryPage />
                  </AppLayout>
                </OrdersWorkspaceProvider>
              </ProtectedRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <SettingsPage />
                </AppLayout>
              </ProtectedRoute>
            }
          >
            <Route index element={<SettingsPage />} />
            <Route path=":section" element={<SettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App

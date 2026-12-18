import SolopsAiWorkspace from '../components/SolopsAi/Host';
import LeadUndoNotice from '../components/LeadUndoNotice';
import WorkspaceRouteBoundary, {lazy} from '../components/WorkspaceRouteBoundary';
const CalendarTaskPage = lazy(() => import("../pages/Calendar/CalendarTaskPage"));
const CalendarWorkspace = lazy(() => import("../pages/Calendar/CalendarWorkspace"));
const LoginSessions = lazy(() => import("../pages/Sessions/LoginSessions"));
const AuditActivity = lazy(() => import("../pages/Audit/AuditActivity"));
import RoleDashboardWorkspace from "../components/RoleDashboardWorkspace";
const LeadRecordPage = lazy(() => import("../pages/Leads/LeadRecordPage"));
const UserDetail = lazy(() => import("../pages/Users/UserDetail"));
const SolarEnquiry = lazy(() => import("../pages/Public/SolarEnquiry"));
const LeadRelatedPage = lazy(() => import("../pages/Leads/LeadRelatedPage"));
const PortalDashboard = lazy(() => import("../pages/Portals/PortalDashboard"));
import {portalRole, homePath} from "../utils/portalRoles";
const FieldWorkspace = lazy(() => import("../pages/Engineer/field/FieldWorkspace"));
import React, { useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, useNavigate, Navigate, useParams } from "react-router-dom";
import WorkspaceLoadingScreen from '../components/WorkspaceLoadingScreen';
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";

const Login = lazy(() => import("../pages/Auth/Login"));
const ForgotPassword = lazy(() => import("../pages/Auth/ForgotPassword"));
const ResetPassword = lazy(() => import("../pages/Auth/ResetPassword"));
const PaymentPage = lazy(() => import("../pages/Subscription/PaymentPage"));
const ChangePassword = lazy(() => import("../pages/Auth/ChangePassword"));
import PrivateRoute from "./PrivateRoute";
import AdminLayout   from "../layouts/AdminLayout";
import ManagerLayout from "../layouts/ManagerLayout";
import SalesLayout   from "../layouts/SalesLayout";
const Dashboard = lazy(() => import("../pages/Dashboard/Dashboard"));
const Users = lazy(() => import("../pages/Users/Users"));
const Leads = lazy(() => import("../pages/Leads/Leads"));
const TodayFollowups = lazy(() => import("../pages/Leads/TodayFollowups"));
const BirthdayEvents = lazy(() => import("../pages/Leads/BirthdayEvents"));
const Reports = lazy(() => import("../pages/Reports/ReportsCenter"));
const SolarChatbot = lazy(() => import("../components/SolopsAi/Page"));
const Settings = lazy(() => import("../pages/Settings/Settings"));
const Profile = lazy(() => import("../pages/Profile/Profile"));
const ManagerDashboard = lazy(() => import("../pages/Manager/ManagerDashboard"));
const TeamMembers = lazy(() => import("../pages/Manager/TeamMembers"));
const ManagerLeads = lazy(() => import("../pages/Manager/ManagerLeads"));
const ManagerProfile = lazy(() => import("../pages/Manager/ManagerProfile"));
const TeamFollowups = lazy(() => import("../pages/Manager/TeamFollowups"));
const ManagerReports = lazy(() => import("../pages/Manager/ManagerReports"));
const SalesDashboard = lazy(() => import("../pages/Sales/SalesDashboard"));
const SalesLeads = lazy(() => import("../pages/Sales/SalesLeads"));
const SalesProfile = lazy(() => import("../pages/Sales/SalesProfile"));

import EngineerLayout    from "../layouts/EngineerLayout";

const SolarCalculator = lazy(() => import("../pages/Calculator/SolarCalculator"));
const QuotationList = lazy(() => import("../pages/Quotations/QuotationList"));
const DynamicWebQuotationView = lazy(() => import("../pages/Quotations/DynamicWebQuotationView"));
const InvoiceList = lazy(() => import("../pages/Invoices/InvoiceList"));
const DynamicInvoiceView = lazy(() => import("../pages/Invoices/DynamicInvoiceView"));
const CustomerReviewPage = lazy(() => import("../pages/Public/CustomerReviewPage"));

const StockList = lazy(() => import("../pages/Stock/StockList"));
const StockDetail = lazy(() => import("../pages/Stock/StockDetail"));
const StockTransactions = lazy(() => import("../pages/Stock/StockTransactions"));
const StockAlerts = lazy(() => import("../pages/Stock/StockAlerts"));
const ProjectsList = lazy(() => import("../pages/Admin/Projects/ProjectsList"));
const ProjectDetail = lazy(() => import("../pages/Admin/Projects/ProjectDetail"));
const SubsidyDetail = lazy(() => import("../pages/Admin/Subsidy/SubsidyDetail"));
const SubsidyTracker = lazy(() => import("../pages/Admin/Subsidy/SubsidyTracker"));
const Announcements = lazy(() => import("../pages/Announcements/Announcements"));
const CustomersList = lazy(() => import("../pages/Customers/CustomersList"));
const CustomerDetail = lazy(() => import("../pages/Customers/CustomerDetail"));
const FinancingHub = lazy(() => import("../pages/Finance/FinancingHub"));

const SubscriptionGuard = ({ children }) => {
  const { user, token } = useAuth();
  const [subStatus, setSubStatus] = useState("Active");
  const [checking, setChecking] = useState(true);

  const checkStatus = async () => {
    if (!token || !user) return;
    try {
      const res = await api.get("/subscription/status");
      const live = res.data?.data?.status;
      localStorage.setItem("subscription_status", live || "Active");
      setSubStatus(live || "Active");
    } catch {
      setSubStatus(localStorage.getItem("subscription_status") || "Active");
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    checkStatus();
    const interval = setInterval(checkStatus, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [token, user]);

  if (checking) return null;

  if (subStatus === "Locked" || subStatus === "Deleted") {
    return <Navigate to="/payment" replace />;
  }

  return children;
};

const HomeOrLogin = () => {
  const { user, token, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (loading) return;
    if (token && user) {
      if (user?.is_password_changed === 0) {
      navigate("/change-password", { replace: true });
      return;
    }
    const role = (user?.role_name || user?.role || "").toLowerCase();
      if (portalRole(user)) {
        navigate(homePath(user), {replace:true});
      } else if (role.includes("manager")) {
        navigate("/manager/dashboard", { replace: true });
      } else if (role.includes("sales")) {
        navigate("/sales/dashboard", { replace: true });
      } else if (role.includes("engineer")) {
        navigate("/engineer/dashboard", { replace: true });
      } else {
        navigate("/dashboard", { replace: true });
      }
    }
  }, [token, user, loading, navigate]);

  if (loading) return null;
  if (!token || !user) return <Login />;
  return null;
};

function RedirectToProject() {
  const { id } = useParams();
  return <Navigate to={`/projects/${id}`} replace />;
}
function RedirectToManagerProject() {
  const { id } = useParams();
  return <Navigate to={`/manager/projects/${id}`} replace />;
}
function RedirectToEngineerProject() {
  const { id } = useParams();
  return <Navigate to={`/engineer/projects/${id}`} replace />;
}

function CalendarLayout(){const {user}=useAuth();return Number(user?.role_id)===3?<SalesLayout/>:Number(user?.role_id)===4?<EngineerLayout/>:Number(user?.role_id)===2?<ManagerLayout/>:<AdminLayout suppressTour/>;}

const AppRoutes = () => {
  return (
    <BrowserRouter>
      <SolopsAiWorkspace />
      <WorkspaceLoadingScreen />
      <LeadUndoNotice />
      <WorkspaceRouteBoundary fullscreen>
      <Routes>
        <Route element={<PrivateRoute />}><Route element={<SubscriptionGuard><CalendarLayout /></SubscriptionGuard>}><Route path="/calculator" element={<SolarCalculator />} /><Route path="/applications/calculator" element={<SolarCalculator />} /><Route path="/sessions" element={<LoginSessions />} /><Route path="/calendar" element={<CalendarWorkspace />} /><Route path="/calendar/tasks/:id" element={<CalendarTaskPage />} /></Route></Route>
        <Route path="/enquire" element={<SolarEnquiry />} />
        <Route path="/"                element={<HomeOrLogin />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password"  element={<ResetPassword />} />
        <Route path="/payment" element={<PaymentPage />} />
        <Route path="/change-password" element={<ChangePassword />} />
        <Route path="/quote/:token" element={<DynamicWebQuotationView />} />
        <Route path="/invoice/:token" element={<DynamicInvoiceView />} />
        <Route path="/review/:token" element={<CustomerReviewPage />} />
        <Route path="/handover-review/:token" element={<CustomerReviewPage />} />

        <Route element={<PrivateRoute allowedRoles={["Admin", "Super Admin"]} />}>
          <Route element={<SubscriptionGuard><AdminLayout /></SubscriptionGuard>}>
            <Route path="/dashboard"  element={<RoleDashboardWorkspace><Dashboard /></RoleDashboardWorkspace>} />
            <Route path="/users"      element={<Users />} />
            <Route path="/users/:id" element={<UserDetail />} />
            <Route path="/leads" element={<Leads />} />
            <Route path="/leads/today-followups" element={<TodayFollowups />} />
            <Route path="/leads/birthdays" element={<BirthdayEvents />} />
            <Route path="/leads/:reference/view" element={<LeadRecordPage />} />
            <Route path="/leads/:reference/history" element={<LeadRecordPage />} />
            <Route path="/customers"   element={<CustomersList />} />
            <Route path="/announcements" element={<Announcements />} />
            <Route path="/customers/:id" element={<CustomerDetail />} />
            <Route path="/quotations" element={<QuotationList />} />
            <Route path="/invoices"   element={<InvoiceList />} />
            <Route path="/loans" element={<Navigate to="/subsidies/loans" replace />} />
            <Route path="/projects"   element={<ProjectsList />} />
            <Route path="/projects/:id" element={<ProjectDetail />} />
            <Route path="/projects/:id/field" element={<RedirectToProject />} />
            <Route path="/subsidies" element={<FinancingHub />} />
            <Route path="/subsidies/loans" element={<FinancingHub />} />
            <Route path="/subsidies/:leadId" element={<SubsidyDetail />} />
            <Route path="/stock"              element={<StockList />} />
            <Route path="/stock/transactions" element={<StockTransactions />} />
            <Route path="/stock/alerts"       element={<StockAlerts />} />
            <Route path="/stock/:id"          element={<StockDetail />} />
            <Route path="/field-work/*" element={<Navigate to="/projects" replace />} />
            <Route path="/reports"    element={<Reports />} />
            <Route path="/ai-chatbot" element={<SolarChatbot />} />
            <Route path="/settings"   element={<Settings />} />
            <Route path="/login-sessions" element={<LoginSessions />} />
            <Route path="/audit" element={<AuditActivity />} />
            <Route path="/profile"    element={<Navigate to="/settings?tab=8" replace />} />
          </Route>
        </Route>

        <Route element={<PrivateRoute allowedRoles={["Manager", "Team Manager"]} />}>
          <Route element={<SubscriptionGuard><ManagerLayout /></SubscriptionGuard>}>
            <Route path="/manager/dashboard"  element={<RoleDashboardWorkspace><ManagerDashboard /></RoleDashboardWorkspace>} />
            <Route path="/manager/team"       element={<TeamMembers />} />
            <Route path="/manager/leads" element={<Leads />} />
            <Route path="/manager/leads/today-followups" element={<TodayFollowups />} />
            <Route path="/manager/leads/birthdays" element={<BirthdayEvents />} />
            <Route path="/manager/leads/:reference/view" element={<LeadRecordPage />} />
            <Route path="/manager/leads/:reference/history" element={<LeadRecordPage />} />
            <Route path="/manager/customers"  element={<CustomersList />} />
            <Route path="/manager/announcements" element={<Announcements />} />
            <Route path="/manager/customers/:id" element={<CustomerDetail />} />
            <Route path="/manager/calculator" element={<SolarCalculator />} />
            <Route path="/manager/quotations" element={<QuotationList />} />
            <Route path="/manager/invoices"   element={<InvoiceList />} />
            <Route path="/manager/loans" element={<Navigate to="/manager/subsidies/loans" replace />} />
            <Route path="/manager/subsidies" element={<FinancingHub />} />
            <Route path="/manager/subsidies/loans" element={<FinancingHub />} />
            <Route path="/manager/subsidies/:leadId" element={<SubsidyDetail />} />
            <Route path="/manager/projects"   element={<ProjectsList />} />
            <Route path="/manager/projects/:id" element={<ProjectDetail />} />
            <Route path="/manager/projects/:id/field" element={<RedirectToManagerProject />} />
            <Route path="/manager/followups"  element={<TeamFollowups />} />
            <Route path="/manager/field-work/*" element={<Navigate to="/manager/projects" replace />} />
            <Route path="/manager/reports" element={<Reports />} />
            <Route path="/manager/reports/team" element={<ManagerReports />} />
            <Route path="/manager/ai-chatbot" element={<SolarChatbot />} />
            <Route path="/manager/settings" element={<Settings />} />
            <Route path="/manager/stock" element={<StockList />} />
            <Route path="/manager/stock/transactions" element={<StockTransactions />} />
            <Route path="/manager/stock/alerts" element={<StockAlerts />} />
            <Route path="/manager/stock/:id" element={<StockDetail />} />
            <Route path="/manager/profile"    element={<Navigate to="/manager/settings?tab=8" replace />} />
          </Route>
        </Route>

        <Route element={<PrivateRoute allowedRoles={["Sales Executive", "Salesperson", "Sales"]} />}>
          <Route element={<SubscriptionGuard><SalesLayout /></SubscriptionGuard>}>
            <Route path="/sales/dashboard"  element={<RoleDashboardWorkspace><SalesDashboard /></RoleDashboardWorkspace>} />
            <Route path="/sales/leads/:leadId/activity/:entryId/:kind" element={<LeadRelatedPage />} />
            <Route path="/sales/leads"      element={<SalesLeads />} />
            <Route path="/sales/followups" element={<Navigate to="/sales/leads/today-followups" replace />} />
            <Route path="/sales/leads/today-followups" element={<TodayFollowups salesMode />} />
            <Route path="/sales/leads/birthdays" element={<BirthdayEvents salesMode />} />
            <Route path="/sales/leads/:reference/view" element={<LeadRecordPage />} />
            <Route path="/sales/leads/:reference/history" element={<LeadRecordPage />} />
            <Route path="/sales/customers" element={<CustomersList />} />
            <Route path="/sales/customers/:id" element={<CustomerDetail />} />
            <Route path="/sales/calculator" element={<SolarCalculator />} />
            <Route path="/sales/quotations" element={<QuotationList />} />
            <Route path="/sales/invoices"   element={<InvoiceList />} />
            <Route path="/sales/profile"    element={<SalesProfile />} />
            <Route path="/sales/subsidies" element={<SubsidyTracker />} />
            <Route path="/sales/subsidies/:leadId" element={<SubsidyDetail />} />
          </Route>
        </Route>

        <Route element={<PrivateRoute allowedRoles={["Site Engineer", "Engineer"]} />}>
          <Route element={<SubscriptionGuard><EngineerLayout /></SubscriptionGuard>}>
            <Route path="/engineer/dashboard" element={<RoleDashboardWorkspace><FieldWorkspace /></RoleDashboardWorkspace>} />
            <Route path="/engineer/surveys" element={<FieldWorkspace mode="surveys" />} />
            <Route path="/engineer/surveys/:id" element={<FieldWorkspace resourceType="survey" />} />
            <Route path="/engineer/tasks" element={<FieldWorkspace mode="tasks" />} />
            <Route path="/engineer/service" element={<FieldWorkspace mode="service" />} />
            <Route path="/engineer/projects" element={<ProjectsList />} />
            <Route path="/engineer/projects/:id" element={<ProjectDetail />} />
            <Route path="/engineer/projects/:id/field" element={<RedirectToEngineerProject />} />
            <Route path="/engineer/calculator" element={<SolarCalculator />} />
            <Route path="/engineer/profile"    element={<Profile />} />
            <Route path="/engineer/subsidies" element={<SubsidyTracker />} />
            <Route path="/engineer/subsidies/:leadId" element={<SubsidyDetail />} />
          </Route>
        </Route>

<Route element={<PrivateRoute allowedRoles={["Finance"]} />}>
<Route element={<SubscriptionGuard><AdminLayout /></SubscriptionGuard>}>
<Route path="/finance/dashboard" element={<RoleDashboardWorkspace><PortalDashboard/></RoleDashboardWorkspace>}/>
<Route path="/finance/stock" element={<StockList/>}/>
<Route path="/finance/stock/transactions" element={<StockTransactions/>}/>
<Route path="/finance/stock/alerts" element={<StockAlerts/>}/>
<Route path="/finance/stock/:id" element={<StockDetail/>}/>
<Route path="/finance/quotations" element={<QuotationList/>}/>
<Route path="/finance/invoices" element={<InvoiceList/>}/>
<Route path="/finance/calculator" element={<SolarCalculator/>}/>
<Route path="/finance/customers" element={<CustomersList/>}/>
<Route path="/finance/customers/:id" element={<CustomerDetail/>}/>
<Route path="/finance/profile" element={<Profile/>}/>
<Route path="/finance/subsidies" element={<SubsidyTracker/>}/>
<Route path="/finance/subsidies/:leadId" element={<SubsidyDetail/>}/>
</Route></Route>
<Route element={<PrivateRoute allowedRoles={["Application Manager"]} />}>
<Route element={<SubscriptionGuard><AdminLayout /></SubscriptionGuard>}>
<Route path="/applications/customers" element={<CustomersList/>}/>
<Route path="/applications/customers/:id" element={<CustomerDetail/>}/>
<Route path="/applications/dashboard" element={<RoleDashboardWorkspace><PortalDashboard/></RoleDashboardWorkspace>}/>
<Route path="/applications/projects" element={<ProjectsList/>}/>
<Route path="/applications/projects/:id" element={<ProjectDetail/>}/>
<Route path="/applications/subsidies" element={<FinancingHub/>}/>
<Route path="/applications/subsidies/loans" element={<FinancingHub/>}/>
<Route path="/applications/subsidies/:leadId" element={<SubsidyDetail/>}/>
<Route path="/applications/profile" element={<Profile/>}/>
</Route></Route>

        <Route path="*" element={<HomeOrLogin />} />
      </Routes>
      </WorkspaceRouteBoundary>
    </BrowserRouter>
  );
};

export default AppRoutes;

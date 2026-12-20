// Employee portal. Created by the hire confirmation (one employment record per hire); employees see only
// their own employment, and their HR requests are private from the company's admins.
import { EmployeeAttendance } from './Attendance.jsx';
import { EmployeeDocuments } from './Documents.jsx';
import { EmployeeHome } from './Home.jsx';
import { EmployeeLeave } from './Leave.jsx';
import { EmployeeOnboarding } from './Onboarding.jsx';
import { EmployeeBenefits, EmployeePayslips } from './Payroll.jsx';
import { EmployeeProfile } from './Profile.jsx';
import { EmployeeRequest, EmployeeRequests } from './Requests.jsx';

export const employeeRoutes = [
  { path: '/employee', view: EmployeeHome, title: 'Home', module: 'home' },
  { path: '/employee/onboarding', view: EmployeeOnboarding, title: 'Onboarding', module: 'onboarding' },
  { path: '/employee/documents', view: EmployeeDocuments, title: 'Documents', module: 'documents' },
  { path: '/employee/leave', view: EmployeeLeave, title: 'Leave', module: 'leave' },
  { path: '/employee/attendance', view: EmployeeAttendance, title: 'Attendance', module: 'attendance' },
  { path: '/employee/payslips', view: EmployeePayslips, title: 'Payslips', module: 'payslips' },
  { path: '/employee/benefits', view: EmployeeBenefits, title: 'Benefits', module: 'benefits' },
  { path: '/employee/requests', view: EmployeeRequests, title: 'HR requests', module: 'requests' },
  { path: '/employee/requests/:id', view: EmployeeRequest, title: 'HR request', module: 'requests' },
  { path: '/employee/profile', view: EmployeeProfile, title: 'My profile', module: 'profile' },
];

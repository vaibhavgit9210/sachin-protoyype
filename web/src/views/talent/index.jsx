// Talent portal (candidates). Separate from client onboarding; every screen is permission-checked by the
// service layer (candidates see only their own applications, and company details only after shortlist).
import { TalentApplication } from './Application.jsx';
import { TalentHome } from './Home.jsx';
import { TalentMessage, TalentMessages } from './Messages.jsx';
import { TalentPrivacy } from './Privacy.jsx';
import { TalentProfile } from './Profile.jsx';
import { TalentRoles } from './Roles.jsx';

export const talentRoutes = [
  { path: '/talent-portal', view: TalentHome, title: 'My applications', module: 'home' },
  { path: '/talent-portal/applications/:id', view: TalentApplication, title: 'Application', module: 'home' },
  { path: '/talent-portal/profile', view: TalentProfile, title: 'My profile', module: 'profile' },
  { path: '/talent-portal/roles', view: TalentRoles, title: 'Open roles', module: 'roles' },
  { path: '/talent-portal/messages', view: TalentMessages, title: 'Messages', module: 'messages' },
  { path: '/talent-portal/messages/:id', view: TalentMessage, title: 'Message', module: 'messages' },
  { path: '/talent-portal/privacy', view: TalentPrivacy, title: 'Privacy & consent', module: 'privacy' },
];

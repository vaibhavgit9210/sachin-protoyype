// Public website + sign-in and sign-up flows.
import { About } from './About.jsx';
import { Contact } from './Contact.jsx';
import { Home } from './Home.jsx';
import { HowItWorks } from './HowItWorks.jsx';
import { Privacy, Terms } from './Legal.jsx';
import { ForgotPassword, Login } from './Login.jsx';
import { Platform } from './Platform.jsx';
import { Pricing } from './Pricing.jsx';
import { Signup } from './Signup.jsx';
import { SolutionPage, SolutionsIndex } from './Solutions.jsx';
import { SOLUTIONS } from '../../content/site.js';
import { Talent } from './Talent.jsx';
import { TalentAside, TalentSignup } from './TalentSignup.jsx';

export const publicRoutes = [
  { path: '/', view: Home, title: 'Your HR, expertly managed' },
  { path: '/solutions', view: SolutionsIndex, title: 'Solutions' },
  { path: '/solutions/:slug', view: SolutionPage, title: (p) => SOLUTIONS.find((s) => s.slug === p.slug)?.title || 'Solutions' },
  { path: '/platform', view: Platform, title: 'Our platform' },
  { path: '/how-it-works', view: HowItWorks, title: 'How it works' },
  { path: '/pricing', view: Pricing, title: 'Pricing' },
  { path: '/about', view: About, title: 'About' },
  { path: '/contact', view: Contact, title: 'Contact' },
  { path: '/talent', view: Talent, title: 'For talent' },
  { path: '/privacy', view: Privacy, title: 'Privacy notice' },
  { path: '/terms', view: Terms, title: 'Terms of use' },
  { path: '/login', view: Login, title: 'Sign in', layout: 'auth' },
  { path: '/forgot-password', view: ForgotPassword, title: 'Reset password', layout: 'auth' },
  { path: '/signup', view: Signup, title: 'Set up your company workspace', layout: 'auth', aside: false },
  { path: '/talent/signup', view: TalentSignup, title: 'Create your talent profile', layout: 'auth', aside: TalentAside },
];

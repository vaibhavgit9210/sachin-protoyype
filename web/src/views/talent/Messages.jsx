// Talent portal — messages with TALHEX (support tickets raised by the candidate).
import { TicketList, TicketThread } from './shared.jsx';

const CATEGORIES = ['recruitment', 'general', 'technical', 'data_request', 'grievance'];

export function TalentMessages({ query }) {
  const defaults = query.new === '1' ? { open: true, category: 'recruitment', subject: query.subject || '' } : undefined;
  return <TicketList base="/talent-portal/messages" categories={CATEGORIES} title="Messages" newLabel="New message" defaults={defaults}
    subtitle="Questions about a role, your profile or your data go to a TALHEX professional — not to the hiring company."
    privacyNote="Messages are visible only to you and TALHEX. Companies never see them."
    empty="Ask your recruiter about an application, or raise a question about your profile or data." />;
}

export function TalentMessage({ params, me }) {
  return <TicketThread id={params.id} base="/talent-portal/messages" backLabel="All messages" me={me} />;
}

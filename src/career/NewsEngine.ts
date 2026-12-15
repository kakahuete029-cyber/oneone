import type { CareerState, InboxMessage, NewsArticle } from './CareerState';

let newsSeq = 1;
let mailSeq = 1;

export function addNews(
  state: CareerState,
  category: NewsArticle['category'],
  title: string,
  body: string,
  clubId?: string
): void {
  state.news.unshift({
    id: `NWS-${state.season}-${newsSeq++}`,
    date: state.currentDate,
    category,
    title,
    body,
    clubId,
  });
  if (state.news.length > 120) {
    state.news.pop();
  }
}

export function addInboxMessage(
  state: CareerState,
  from: string,
  subject: string,
  body: string,
  actionScreen?: string
): void {
  const msg: InboxMessage = {
    id: `MSG-${state.season}-${mailSeq++}`,
    date: state.currentDate,
    from,
    subject,
    body,
    read: false,
    archived: false,
    actionScreen,
  };
  state.inbox.unshift(msg);
  if (state.inbox.length > 80) {
    state.inbox.pop();
  }
}

export function toggleInboxArchive(state: CareerState, messageId: string): void {
  const msg = state.inbox.find((m) => m.id === messageId);
  if (msg) {
    msg.archived = !msg.archived;
    msg.read = true;
  }
}

export function markAllInboxRead(state: CareerState): void {
  for (const m of state.inbox) {
    m.read = true;
  }
}

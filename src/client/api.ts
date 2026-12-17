export interface PublicEvent {
  title: string;
  organizerName: string | null;
  giftDate: string | null;
  budget: string | null;
  message: string | null;
  registrationsOpen: boolean;
  organizerSeesAssignments: boolean;
  drawn: boolean;
  createdAt: string;
}

export interface PublicParticipant {
  id: string;
  firstName: string;
  lastName: string;
}

export interface AdminParticipant extends PublicParticipant {
  giftGiven: boolean;
  giftGivenAt: string | null;
  remindedAt: string | null;
  receiver?: { firstName: string; lastName: string } | null;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  const data = (await response.json().catch(() => ({}))) as { error?: string } & T;
  if (!response.ok) {
    throw new Error(data.error ?? 'Une erreur est survenue. Réessaie dans un instant.');
  }
  return data;
}

export const api = {
  createEvent(body: {
    title: string;
    organizerName?: string;
    giftDate?: string;
    budget?: string;
    message?: string;
    organizerSeesAssignments: boolean;
  }) {
    return request<{ event: PublicEvent; inviteToken: string; adminToken: string }>(
      '/api/events',
      { method: 'POST', body: JSON.stringify(body) },
    );
  },

  getEvent(inviteToken: string) {
    return request<{
      event: PublicEvent;
      participants: PublicParticipant[];
      participantCount: number;
    }>(`/api/events/${encodeURIComponent(inviteToken)}`);
  },

  register(
    inviteToken: string,
    body: { firstName: string; lastName: string; wish?: string; stayAnonymous: boolean },
  ) {
    return request<{ participantToken: string; participant: PublicParticipant }>(
      `/api/events/${encodeURIComponent(inviteToken)}/participants`,
      { method: 'POST', body: JSON.stringify(body) },
    );
  },

  getMe(participantToken: string) {
    return request<{
      participant: {
        firstName: string;
        lastName: string;
        wish: string | null;
        stayAnonymous: boolean;
        giftGiven: boolean;
      };
      event: PublicEvent;
      receiver: { firstName: string; lastName: string; wish: string | null } | null;
      receivedGift: {
        given: boolean;
        giver: { firstName: string; lastName: string } | null;
      };
    }>(`/api/me/${encodeURIComponent(participantToken)}`);
  },

  updateWish(participantToken: string, wish: string) {
    return request<{ wish: string | null; stayAnonymous: boolean }>(
      `/api/me/${encodeURIComponent(participantToken)}`,
      { method: 'PATCH', body: JSON.stringify({ wish }) },
    );
  },

  updateAnonymity(participantToken: string, stayAnonymous: boolean) {
    return request<{ wish: string | null; stayAnonymous: boolean }>(
      `/api/me/${encodeURIComponent(participantToken)}`,
      { method: 'PATCH', body: JSON.stringify({ stayAnonymous }) },
    );
  },

  setMyGift(participantToken: string, given: boolean) {
    return request<{ giftGiven: boolean }>(
      `/api/me/${encodeURIComponent(participantToken)}/gift`,
      { method: 'POST', body: JSON.stringify({ given }) },
    );
  },

  getAdmin(adminToken: string) {
    return request<{
      event: PublicEvent;
      participants: AdminParticipant[];
      stats: { total: number; giftsGiven: number; giftsPending: number };
    }>(`/api/admin/${encodeURIComponent(adminToken)}`);
  },

  setRegistrations(adminToken: string, open: boolean) {
    return request<{ registrationsOpen: boolean }>(
      `/api/admin/${encodeURIComponent(adminToken)}/registrations`,
      { method: 'PATCH', body: JSON.stringify({ open }) },
    );
  },

  draw(adminToken: string) {
    return request<{ drawn: boolean; participantCount: number }>(
      `/api/admin/${encodeURIComponent(adminToken)}/draw`,
      { method: 'POST', body: '{}' },
    );
  },

  cancelDraw(adminToken: string) {
    return request<{ drawn: boolean; registrationsOpen: boolean }>(
      `/api/admin/${encodeURIComponent(adminToken)}/draw/cancel`,
      { method: 'POST', body: '{}' },
    );
  },

  deleteParticipant(adminToken: string, participantId: string) {
    return request<{ deleted: boolean }>(
      `/api/admin/${encodeURIComponent(adminToken)}/participants/${encodeURIComponent(participantId)}`,
      { method: 'DELETE' },
    );
  },

  regenerateToken(adminToken: string, participantId: string) {
    return request<{ participantToken: string }>(
      `/api/admin/${encodeURIComponent(adminToken)}/participants/${encodeURIComponent(participantId)}/token`,
      { method: 'POST', body: '{}' },
    );
  },

  setParticipantGift(adminToken: string, participantId: string, given: boolean) {
    return request<{ giftGiven: boolean; giftGivenAt: string | null }>(
      `/api/admin/${encodeURIComponent(adminToken)}/participants/${encodeURIComponent(participantId)}/gift`,
      { method: 'POST', body: JSON.stringify({ given }) },
    );
  },

  setParticipantReminded(adminToken: string, participantId: string, reminded: boolean) {
    return request<{ remindedAt: string | null }>(
      `/api/admin/${encodeURIComponent(adminToken)}/participants/${encodeURIComponent(participantId)}/remind`,
      { method: 'POST', body: JSON.stringify({ reminded }) },
    );
  },
};

export function absoluteUrl(path: string): string {
  return `${window.location.origin}${path}`;
}

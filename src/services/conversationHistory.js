// Read the latest revision before changing visibility: every completed turn updates it.
// A changed account or disposed view must never apply a late response.
export async function changeConversationArchive(request, id, archived, active = () => true) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id || '')) throw Error('对话编号格式不正确。');
  const saved = await request('conversations/' + id);
  if (!active()) return null;
  const current = saved.conversation;
  if (current?.id !== id || !current.updated_at) throw Error('对话信息未读取完整，请刷新列表后重试。');
  if (Boolean(current.archived_at) === archived) return current;
  const result = await request(`conversations/${id}/${archived ? 'archive' : 'restore'}`, { body: { revision: current.updated_at } });
  if (!active()) return null;
  if (result.conversation?.id !== id || Boolean(result.conversation.archived_at) !== archived) throw Error('操作暂未得到确认，请刷新列表后重试。');
  return result.conversation;
}

export function updateConversationLists(lists, changed) {
  const recent = items => items.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
  const source = value => Array.isArray(value) ? value.filter(item => item && item.id) : [];
  const conversations = source(lists.conversations).filter(item => item.id !== changed.id);
  const deletedConversations = source(lists.deletedConversations).filter(item => item.id !== changed.id);
  (changed.archived_at ? deletedConversations : conversations).push(changed);
  return { conversations: recent(conversations), deletedConversations: recent(deletedConversations) };
}

export const missingCurrentConversation = (journal, conversations) => Boolean(journal.conversationId && !(Array.isArray(conversations) ? conversations : []).some(item => item?.id === journal.conversationId));

export async function purgeConversation(request, id, active = () => true) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id || '')) throw Error('对话编号格式不正确。');
  const saved = await request('conversations/' + id);
  if (!active()) return false;
  const current = saved.conversation;
  if (current?.id !== id || !current.updated_at) throw Error('对话信息未读取完整，请刷新列表后重试。');
  const result = await request(`conversations/${id}/purge`, { body: { revision: current.updated_at } });
  if (!active()) return false;
  if (result.deleted !== true) throw Error('永久删除未得到确认，请刷新列表后重试。');
  return true;
}

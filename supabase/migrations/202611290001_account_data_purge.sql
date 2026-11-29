-- Permanent deletion is explicit and owner-scoped. Visibility changes still use archive/trash first.
begin;
grant delete on public.itinerary_cards, public.guide_conversations to authenticated;
drop policy if exists itinerary_cards_delete_own on public.itinerary_cards;
create policy itinerary_cards_delete_own on public.itinerary_cards
  for delete to authenticated using ((select auth.uid())=user_id);
notify pgrst, 'reload schema';
commit;

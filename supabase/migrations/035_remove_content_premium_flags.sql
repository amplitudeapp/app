-- Modèle payant uniquement (paiement avant création de compte) : plus de distinction
-- gratuit/premium au niveau du contenu. L'accès à l'app dépend uniquement de
-- profiles.subscription_status (voir is_premium_profile), jamais du contenu lui-même.
-- Ces colonnes n'étaient déjà utilisées dans aucune policy RLS (videos_read/methods_read
-- ne filtrent que sur status = 'published' / using (true)).

alter table public.videos drop column if exists is_premium;
alter table public.methods drop column if exists is_premium;

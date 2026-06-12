# Sync contenu — SaaS → Supabase → App

## Architecture

```
SaaS Admin (CMS)
    │  upload / remplacement vidéo Vimeo
    │  upsert programmes + séances
    ▼
Supabase (source de vérité mobile)
    │  tables programs, videos
    │  status: draft → published
    ▼
App mobile Amplitude
    │  contentService (lecture anon + RLS)
    │  lecteur Vimeo embarqué (WebView)
```

Le SaaS écrit dans Supabase avec la **service role key** (jamais exposée dans l'app). L'app mobile ne lit que le contenu `published`.

## Table `video_exercises` (trainings complémentaires)

Prescription créée sur le SaaS pour chaque training `complementary` :

| Colonne | Rôle |
|---------|------|
| `id` | Identifiant stable (ex. `ex-ge-comp-1-ischio`) |
| `video_id` | Training parent (`vid-ge-comp-1`) |
| `name` | Nom de l'exercice |
| `muscle_groups` | Zones ciblées (texte libre) |
| `target_sets` | Nombre de séries prescrites |
| `target_reps` | Répétitions prescrites par série |
| `sort_order` | Ordre d'affichage dans l'app |

L'app affiche ces exercices avec des champs **kg** (charge réalisée) et **reps** (réalisées) par série. Les logs utilisateur sont stockés dans `workout_set_logs` liés à `session_logs`.

```sql
insert into public.video_exercises (
  id, video_id, name, muscle_groups, sort_order, target_sets, target_reps
) values (
  'ex-ge-comp-1-ischio', 'vid-ge-comp-1',
  'Étirement ischio-jambiers actif', 'Ischios, Adducteurs', 1, 2, 8
)
on conflict (id) do update set
  target_sets = excluded.target_sets,
  target_reps = excluded.target_reps,
  updated_at = now();
```

## Table `videos`

| Colonne | Rôle |
|---------|------|
| `id` | Identifiant stable (ex. `vid-ge-signature`) |
| `vimeo_video_id` | ID Vimeo (ex. `76979871`) |
| `vimeo_hash` | Hash `?h=` pour vidéos non listées / privées |
| `status` | `draft` (SaaS only) · `published` (visible app) · `archived` |
| `updated_at` | Horodatage auto — déclenché à chaque update SaaS |

## Workflow SaaS

1. **Créer / remplacer** la vidéo sur Vimeo (compte Amplitude)
2. **Récupérer** `vimeo_video_id` (+ `hash` si privée)
3. **Upsert** dans Supabase :

```sql
insert into public.videos (
  id, program_id, title, description,
  duration_seconds, thumbnail_url,
  vimeo_video_id, vimeo_hash,
  type, week_number, order_in_week,
  status, published_at
) values (
  'vid-ge-signature', 'prog-grand-ecart',
  'Cours Signature — Grand Écart', '…',
  1500, 'https://…',
  '123456789', null,
  'signature', 1, 1,
  'published', now()
)
on conflict (id) do update set
  vimeo_video_id = excluded.vimeo_video_id,
  vimeo_hash = excluded.vimeo_hash,
  title = excluded.title,
  duration_seconds = excluded.duration_seconds,
  thumbnail_url = excluded.thumbnail_url,
  status = excluded.status,
  published_at = coalesce(excluded.published_at, public.videos.published_at),
  updated_at = now();
```

4. L'app recharge le contenu au prochain lancement (ou via pull-to-refresh à ajouter).

## Migrations Supabase

- Nouveau projet : `001_initial_schema.sql` → `seed.sql`
- Projet existant avec `stream_url` : exécuter `002_vimeo_videos.sql` puis re-seed

## Notes Vimeo

- Cours **signature** : contrôles Vimeo visibles (`mode: signature`)
- Trainings **complémentaires** : overlay timer Amplitude, contrôles Vimeo masqués (`mode: complementary`)
- Les IDs du seed (`76979871`, etc.) sont des vidéos publiques de démo — à remplacer par vos uploads Vimeo

-- Onboarding slide images (public read for mobile app)

insert into public.app_settings (key, value)
values
  (
    'onboarding_image_1',
    'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=1200&q=80'
  ),
  (
    'onboarding_image_2',
    'https://images.unsplash.com/photo-1518611012118-696072aa579a?w=1200&q=80'
  ),
  (
    'onboarding_image_3',
    'https://images.unsplash.com/photo-1571019614242-c5c5dee9f50e?w=1200&q=80'
  )
on conflict (key) do nothing;

create policy "app_settings_onboarding_read" on public.app_settings
  for select
  using (
    key in (
      'onboarding_image_1',
      'onboarding_image_2',
      'onboarding_image_3'
    )
  );

ALTER TABLE public.screens ADD COLUMN audio_enabled boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.screens.audio_enabled IS 'When true, the player plays video ads with sound on this screen.';
UPDATE public.screens SET audio_enabled = true WHERE id = 'bfc1ea44-7204-4f33-b943-105d27c2bc83';
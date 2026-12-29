-- Only masters are upgraded. Existing stores keep their copied published/draft JSON.
-- Preserve every existing design field and any in-progress draft independently.
UPDATE design_templates
SET published_json=CASE WHEN json_type(published_json,'$.menuStyle') IS NULL
      THEN json_set(published_json,'$.menuStyle',json('{"palette":"sage"}')) ELSE published_json END,
    draft_json=CASE WHEN json_type(draft_json,'$.menuStyle') IS NULL
      THEN json_set(draft_json,'$.menuStyle',json('{"palette":"sage"}')) ELSE draft_json END,
    version=version+CASE WHEN json_type(published_json,'$.menuStyle') IS NULL THEN 1 ELSE 0 END,
    draft_revision=draft_revision+1
WHERE id IN ('general','noctiva','pastry','restaurant')
  AND json_type(published_json)='object' AND json_type(draft_json)='object'
  AND (json_type(published_json,'$.menuStyle') IS NULL OR json_type(draft_json,'$.menuStyle') IS NULL);

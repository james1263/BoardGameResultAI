select column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name = 'score_templates'
  and column_name in ('id','owner_id','bgg_name','is_shared','is_official',
                      'is_temp','use_count','last_used_at','created_at')
order by column_name;
-- 預期 9 列；少一列就貼回來，我改函式

select proname from pg_proc
where proname = 'get_popular_dedicated_templates';
-- 跑完主檔後再跑，預期 1 列
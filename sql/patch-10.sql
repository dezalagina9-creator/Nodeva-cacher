-- patch-10: السماح بأنواع النشاط الجديدة (مستشفيات/سياحة/خدمات) في دوال الاختيار وإعادة الضبط
do $$ declare d text; f text; begin
  foreach f in array array['nv_set_activities(text[],text)','nv_admin_reset_activity(uuid,text[],text)'] loop
    select pg_get_functiondef(f::regprocedure) into d;
    if d not like '%''service''%' then
      d := replace(d, '''contracting'',''other''', '''contracting'',''health'',''tourism'',''service'',''other''');
      execute d;
    end if;
  end loop;
end $$;

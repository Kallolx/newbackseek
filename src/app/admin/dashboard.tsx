'use client';
import Link from 'next/link';
import { usePathname,useRouter } from 'next/navigation';
import { useEffect,useState } from 'react';
import { useDebouncedValue } from '@mantine/hooks';
import { AreaChart } from '@mantine/charts';
import { ActionIcon,AppShell,Avatar,Badge,Box,Breadcrumbs,Burger,Button,Group,Menu,Modal,NavLink,Paper,ScrollArea,SegmentedControl,Select,SimpleGrid,Skeleton,Stack,Text,TextInput,Title } from '@mantine/core';
import { FiTrendingUp,FiCalendar,FiUserPlus,FiWifi,FiLock,FiActivity,FiArrowUp,FiCheck,FiChevronRight,FiEdit2,FiExternalLink,FiFileText,FiFlag,FiFolder,FiGrid,FiImage,FiLogOut,FiMapPin,FiMoreHorizontal,FiPause,FiPlay,FiPlus,FiRefreshCw,FiSearch,FiShield,FiTrash2,FiUsers,FiX } from 'react-icons/fi';
import { adminRoutes } from './admin-routes';
import { adStatuses,statusColor,type Ad,type AdStatus,type CategoryGroup,type LocationCountry } from './admin-data';
import { adminApi,useAdminResource } from './live-api';
import { Publisher,type PublishRequest } from './publisher';
import { ImportCenter } from './import-center';
import type { ImportedPost } from './saved-post-import';
import { FoundPost } from './found-post';
import { Monitoring } from './monitoring';
import { SecurityCenter } from './security';
import { VpnCenter } from './vpn';
import { MediaCenter } from './media-center';
import { UsersList,type UserRow } from './users-list';
import { TeamCenter } from './team';
import { PostPlanner } from './planner';
import { SeoCenter } from './seo';
import { ViewsCenter } from './views';
import { LiveVisitorPill } from './live-visitor-pill';
import { canOpen,type Account } from './access';
import { AdminMobileNavigation } from './mobile-navigation';
import { PostCard } from '../../components/post-card';
import { PhotoGallery } from '../../components/photo-gallery';
import { PostPagination } from '../../components/post-pagination';
import { EmptyState } from '../../components/page-state';
import { toast } from '../../components/toast';
import styles from './admin.module.css';

type LiveRow={verified?:boolean;verified_by_admin?:boolean;id:string;title?:string;description?:string;category_slug?:string;owner?:string;username?:string;email?:string;contact_email?:string;role?:string;status:string;targets?:string[];images?:{id:string;variants:Variants}[];variants?:Variants;age?:number;location?:string;phone?:string;updated_at?:string;created_at:string;ad_id?:string;reason?:string;notes?:string;email_verified_at?:string;ad_count?:number};
type Variants={card?:{url:string};full?:{url:string}};
type Listing={items:LiveRow[];total:number;page:number;pageSize:number};
type Summary={counts:{users:number;ads:number;published:number;pending:number;media:number;reports:number;verifications:number};daily:{day:string;ads:number;users:number}[]};
const nav=[['Overview',FiGrid],['Views',FiTrendingUp],['Ads',FiFileText],['Publish',FiPlus],['Import',FiFolder],['Bump post',FiArrowUp],['Distribute post',FiMapPin],['Post planner',FiCalendar],['SEO',FiTrendingUp],['Users',FiUsers],['Media',FiImage],['Reports',FiFlag],['Verification',FiShield],['System health',FiActivity],['Security',FiLock],['VPN',FiWifi],['Team',FiUserPlus]] as const;
type Screen=typeof nav[number][0];
const label=(screen:string)=>screen==='Ads'?'All Ads':screen==='Publish'?'Ad Publish':screen==='Import'?'Import posts':screen;
function mapAd(row:LiveRow):Ad{return{id:Number(row.id),title:row.title||'',description:row.description||'',category:row.category_slug||'',owner:row.owner||'',targets:row.targets||[],images:(row.images||[]).flatMap(image=>image.variants.card?.url?[image.variants.card.url]:[]),status:(row.status[0].toUpperCase()+row.status.slice(1)) as AdStatus,updated:row.updated_at||row.created_at,age:row.age,location:row.location,phone:row.phone,email:row.contact_email||''};}
function Status({value}:{value:string}){return <Badge variant="light" color={statusColor(value)} radius="sm" style={{textTransform:'capitalize'}}>{value}</Badge>;}
function LoadingRows(){return <Stack gap="sm" aria-label="Loading records" aria-busy="true">{[0,1,2,3].map(i=><Paper key={i} withBorder p="md" radius="md"><Group wrap="nowrap"><Skeleton height={54} width={54} radius="md"/><Stack style={{flex:1}} gap={8}><Skeleton height={12} width="62%"/><Skeleton height={9} width="85%"/><Skeleton height={9} width="35%"/></Stack></Group></Paper>)}</Stack>;}
function RowMenu({children,label:aria}:{children:React.ReactNode;label:string}){return <Menu withinPortal position="bottom-end" width={225}><Menu.Target><ActionIcon aria-label={aria} variant="subtle" color="gray" size="lg"><FiMoreHorizontal size={20}/></ActionIcon></Menu.Target><Menu.Dropdown>{children}</Menu.Dropdown></Menu>;}
function publicAdHref(ad:Ad){return ad.status==='Published'&&ad.targets[0]?`${ad.targets[0]}/${ad.category}/${ad.id}`:'';}

export function AdminDashboard({locations,categories}:{locations:LocationCountry[];categories:CategoryGroup[]}){
 const pathname=usePathname(),router=useRouter();const screen=(Object.entries(adminRoutes).find(([,path])=>path===pathname)?.[0]||'Overview') as Screen;
 const [opened,setOpened]=useState(false),[query,setQuery]=useState(''),[debounced]=useDebouncedValue(query,250),[status,setStatus]=useState<string|null>(null),[page,setPage]=useState(1),[view,setView]=useState('List');
 const [source,setSource]=useState<Ad>(),[postId,setPostId]=useState(''),[found,setFound]=useState<Ad>(),[finding,setFinding]=useState(false),[busy,setBusy]=useState(false),[photo,setPhoto]=useState('');
 const [adPreview,setAdPreview]=useState<{id:number;title:string;images:string[]}|null>(null);
 const [imported,setImported]=useState<ImportedPost[]>([]),[activeImportId,setActiveImportId]=useState<string|null>(null);
 const activeImport=imported.find(post=>post.id===activeImportId);
 const [confirm,setConfirm]=useState<{title:string;description:string;run:()=>Promise<unknown>}|null>(null);
 const summary=useAdminResource<Summary>('/admin/summary');const me=useAdminResource<{user:Account}>('/auth/me');
 // Managers see only the sections an administrator granted them (the API enforces the same).
 const account=me.data?.user,manager=account?.role==='manager',may=(name:string)=>canOpen(account,name),allowed=may(screen),menu=nav.filter(([name])=>may(name));
 const collection=!allowed?null:screen==='Ads'?'ads':screen==='Users'?'users':screen==='Reports'?'reports':screen==='Verification'?'verifications':null;
 const list=useAdminResource<Listing>(collection?`/admin/${collection}?page=${page}&search=${encodeURIComponent(debounced)}&status=${status||''}`:null);
 
 useEffect(()=>{const params=new URLSearchParams(window.location.search);const timer=setTimeout(()=>{setQuery(screen==='Ads'?params.get('search')||params.get('owner')||'':'');setStatus(null);setPage(1);setOpened(false);},0);return()=>clearTimeout(timer);},[screen]);
 useEffect(()=>{if(screen!=='Publish'||!activeImportId)return;const frame=requestAnimationFrame(()=>{window.scrollTo({top:0,behavior:'auto'});document.getElementById('main')?.scrollTo({top:0,behavior:'auto'});});return()=>cancelAnimationFrame(frame);},[screen,activeImportId]);
 // The manager portal is the same app: name its browser tab "BackpageNew Manager".
 useEffect(()=>{if(!window.location.hostname.startsWith('manager.'))return;const fix=()=>{if(/BackpageNew Admin|^Admin – /.test(document.title))document.title=document.title.replace('BackpageNew Admin','BackpageNew Manager').replace(/^Admin – /,'Manager – ');};fix();const timer=setTimeout(fix,300);return()=>clearTimeout(timer);},[pathname]);
 // A section this account cannot open: go to the first one it can.
 const firstAllowed=menu[0]?.[0];
 useEffect(()=>{if(account&&!allowed&&firstAllowed)router.replace(adminRoutes[firstAllowed]);},[account,allowed,firstAllowed,router]);
 const reload=()=>{list.reload();summary.reload();};
 async function action(run:()=>Promise<unknown>,message:string){setBusy(true);try{await run();toast.success(message);reload();return true;}catch(error){toast.error(error instanceof Error?error.message:'The action failed. Please retry.');return false;}finally{setBusy(false);}}
 async function lookup(event?:React.FormEvent){event?.preventDefault();if(!/^\d+$/.test(postId)){toast.error('Enter a numeric Post ID.');return;}setFinding(true);setFound(undefined);try{const {post}=await adminApi<{post:LiveRow}>('/admin/ads/'+postId);setFound(mapAd(post));}catch(error){toast.error((error as Error).message);}finally{setFinding(false);}}
 async function bump(ad:Ad){if(await action(()=>adminApi(`/admin/ads/${ad.id}/bump`,{method:'POST',body:'{}'}),'Post moved to the top.'))setFound({...ad,bumped:true});}
 const edit=(ad:Ad)=>{setActiveImportId(null);setSource(ad);router.push(adminRoutes.Publish);};
 const findPage=(ad:Ad,destination:'Bump post'|'Distribute post')=>{setFound(ad);setPostId(String(ad.id));router.push(adminRoutes[destination]);};
 async function publication(request:PublishRequest){
  const ok=await action(async()=>{
   if(screen==='Distribute post'&&found){await adminApi(`/admin/ads/${found.id}/destinations`,{method:'POST',body:JSON.stringify({cityHrefs:request.targets})});const {post}=await adminApi<{post:LiveRow}>(`/admin/ads/${found.id}`);setFound(mapAd(post));return;}
   const body={title:request.titles[0],description:request.description,categorySlug:request.category,owner:request.owner,cityHrefs:request.targets,age:request.age,location:request.location,phone:request.phone,contactEmail:request.email||'',mediaIds:request.mediaIds||[]};
   await adminApi(source?`/admin/ads/${source.id}`:'/admin/ads',{method:source?'PATCH':'POST',body:JSON.stringify(body)});
  },screen==='Distribute post'?'Destinations added.':source?'Ad updated.':'Ad published.');
  if(ok&&screen!=='Distribute post'){
   setSource(undefined);
   if(activeImport){setImported(items=>items.map(item=>item.id===activeImport.id?{...item,posted:true,pictures:[]}:item));setActiveImportId(null);router.push(adminRoutes.Import);}
   else router.push(adminRoutes.Ads);
  }
  if(!ok)throw new Error('Publication was not saved. Review the message and retry.');
 }
 const deleteAd=(ad:Ad)=>setConfirm({title:`Delete ad #${ad.id}?`,description:'This removes the ad from every public city listing. Its record is retained for recovery and review.',run:()=>adminApi(`/admin/ads/${ad.id}`,{method:'DELETE'})});
 const adMenu=(ad:Ad)=>{const href=publicAdHref(ad);return <RowMenu label={`Actions for ad ${ad.id}`}><Menu.Label>Current status: {ad.status}</Menu.Label><Menu.Item component="a" href={href||undefined} target="_blank" rel="noopener noreferrer" disabled={!href} leftSection={<FiExternalLink/>}>View ad</Menu.Item>{may('Publish')&&<Menu.Item leftSection={<FiEdit2/>} onClick={()=>edit(ad)}>Edit ad</Menu.Item>}{may('Bump post')&&<Menu.Item leftSection={<FiArrowUp/>} onClick={()=>findPage(ad,'Bump post')}>Bump by Post ID</Menu.Item>}{may('Distribute post')&&<Menu.Item leftSection={<FiMapPin/>} onClick={()=>findPage(ad,'Distribute post')}>Add destination cities</Menu.Item>}<Menu.Divider/>{ad.status!=='Published'&&<Menu.Item color="teal" leftSection={<FiPlay/>} onClick={()=>void action(()=>adminApi(`/admin/ads/${ad.id}/status`,{method:'POST',body:JSON.stringify({status:'published'})}),'Ad published.')}>Publish ad</Menu.Item>}{ad.status==='Published'&&<Menu.Item leftSection={<FiPause/>} onClick={()=>void action(()=>adminApi(`/admin/ads/${ad.id}/status`,{method:'POST',body:JSON.stringify({status:'paused'})}),'Ad paused.')}>Pause ad</Menu.Item>}{ad.status!=='Rejected'&&<Menu.Item color="red" leftSection={<FiX/>} onClick={()=>setConfirm({title:`Reject ad #${ad.id}?`,description:'The ad will be removed from public listings.',run:()=>adminApi(`/admin/ads/${ad.id}/status`,{method:'POST',body:JSON.stringify({status:'rejected'})})})}>Reject ad</Menu.Item>}<Menu.Divider/><Menu.Item color="red" leftSection={<FiTrash2/>} onClick={()=>deleteAd(ad)}>Delete ad</Menu.Item></RowMenu>;};
 const rows=list.data?.items||[];const countriesByCity=new Map(locations.flatMap(country=>country.regions.flatMap(region=>region.cities.map(city=>[city.id,`${city.name} · ${region.name} · ${country.name}`]))));
 return <div className={styles.admin}><AppShell header={{height:64}} navbar={{width:245,breakpoint:'md',collapsed:{mobile:!opened}}} padding={{base:'sm',md:'xl'}}>
  <AppShell.Header><Group h="100%" px="md" justify="space-between" wrap="nowrap">
    <Group wrap="nowrap"><Burger opened={opened} onClick={()=>setOpened(!opened)} hiddenFrom="md" size="sm" aria-label="Toggle navigation"/><Link href="/admin"><img className={styles.logo} src="/brand/backpage-new-logo.png" alt="BackpageNew" width={150} height={50}/></Link><Breadcrumbs visibleFrom="sm" separator={<FiChevronRight size={13}/>}><Text size="sm" c="dimmed">{manager?'Manager portal':'Administration'}</Text><Text size="sm" fw={600}>{label(screen)}</Text></Breadcrumbs></Group>
    <Group gap="xs" wrap="nowrap">
      {may('Views') && <LiveVisitorPill />}
      <ActionIcon variant="subtle" aria-label="Refresh live data" onClick={reload} loading={list.loading}><FiRefreshCw/></ActionIcon>
      <Menu><Menu.Target><ActionIcon aria-label={manager?'Manager account':'Administrator account'} variant="subtle" size="lg"><Avatar size="sm" radius="xl">{(account?.display_name||account?.username||'').slice(0,2).toUpperCase()||'··'}</Avatar></ActionIcon></Menu.Target><Menu.Dropdown><Menu.Label>{account?.display_name||account?.username||''}{account?` · ${manager?'Manager':'Administrator'}`:''}</Menu.Label><Menu.Item component="a" href="https://backpagenew.com" leftSection={<FiExternalLink/>}>Public site</Menu.Item><Menu.Item color="red" leftSection={<FiLogOut/>} onClick={()=>void action(async()=>{await adminApi('/auth/logout',{method:'POST'});window.location.replace('/login');},'Logged out.')}>Log out</Menu.Item></Menu.Dropdown></Menu>
    </Group>
  </Group></AppShell.Header>
  <AppShell.Navbar p="sm" className={styles.sidebar}><AppShell.Section grow component={ScrollArea}>{!account?[0,1,2,3,4,5].map(i=><Skeleton key={i} height={30} mb={8} radius="sm"/>):menu.map(([name,Icon])=><NavLink key={name} label={label(name)} component={Link} href={adminRoutes[name]} active={screen===name} leftSection={<Icon size={17}/>} onClick={()=>{setOpened(false);if(name==='Publish'){setSource(undefined);setActiveImportId(null);}}}/>)}</AppShell.Section></AppShell.Navbar>
  <AppShell.Main id="main"><Box className={styles.content}><Group justify="space-between" mb="lg" wrap="nowrap"><div><Title order={1} size="h2">{label(screen)}</Title><Text size="sm" c="dimmed">{screen==='Overview'?'Live account, listing and review activity.':screen==='Users'?'Manage member access and account status.':screen==='Media'?'Pictures, storage use and health of the image system.':''}</Text></div>{allowed&&may('Publish')&&['Overview','Ads'].includes(screen)&&<Button style={{flexShrink:0}} leftSection={<FiPlus/>} onClick={()=>{setSource(undefined);setActiveImportId(null);router.push(adminRoutes.Publish);}}>Create ad</Button>}</Group>
  {!account?<LoadingRows/>:!allowed?<EmptyState title="No access to this section" description={menu.length?'Opening a section you can use…':'Your account has no sections yet. Ask an administrator to give you access.'}/>:<>
  {screen==='Overview'&&<Stack><SimpleGrid cols={{base:2,lg:4}}>{[['Published ads',summary.data?.counts.published,'Ads'],['Pending ads',summary.data?.counts.pending,'Ads'],['Member accounts',summary.data?.counts.users,'Users'],['Open reports',summary.data?.counts.reports,'Reports']].map(([name,count,destination])=><Paper key={String(name)} withBorder p="md" radius="md"><Text size="sm" c="dimmed">{name}</Text>{summary.loading?<Skeleton height={32} mt="xs"/>:<Title order={2}>{count??0}</Title>}{may(String(destination))&&<Button variant="subtle" size="compact-xs" mt="sm" onClick={()=>router.push(adminRoutes[destination as Screen])}>View {String(name).toLowerCase()}</Button>}</Paper>)}</SimpleGrid><Paper withBorder p="md" radius="md"><Title order={3} size="h4" mb="md">New ads and accounts · last 7 days</Title>{summary.loading?<Skeleton height={220}/>:summary.error?<EmptyState title="Activity could not load" description="Retry to get current figures." action="Retry" onAction={summary.reload}/>:<AreaChart h={220} data={summary.data?.daily||[]} dataKey="day" series={[{name:'ads',color:'indigo.6'},{name:'users',color:'teal.6'}]} withLegend/>}</Paper><Monitoring compact/></Stack>}
  {screen==='Views'&&<ViewsCenter/>}
  {screen==='System health'&&<Monitoring/>}
  {screen==='Security'&&<SecurityCenter/>}
  {screen==='VPN'&&<VpnCenter/>}
  {screen==='Media'&&<MediaCenter canViewAds={may('Ads')}/>}
  {screen==='Import'&&<ImportCenter defaultOwner={account.username} posts={imported} onImport={posts=>setImported(current=>{const merged=new Map(current.map(post=>[post.id,post]));for(const post of posts)if(!merged.get(post.id)?.posted)merged.set(post.id,post);return [...merged.values()];})} onOpen={post=>{setSource(undefined);setActiveImportId(post.id);router.push(adminRoutes.Publish,{scroll:true});}} onRemove={id=>setImported(current=>current.filter(post=>post.id!==id))} onClear={()=>setImported([])}/>}
  {collection&&<Paper withBorder p={{base:'sm',md:'md'}} radius="md"><Stack><Group wrap={screen==='Ads'?'wrap':'nowrap'} gap="xs"><TextInput style={{flex:1,minWidth:0}} leftSection={<FiSearch/>} placeholder={screen==='Ads'?'Search ID, title or owner':'Search records'} value={query} onChange={event=>{setQuery(event.currentTarget.value);setPage(1);}} aria-label="Search records"/>{screen!=='Media'&&<Select className={styles.statusFilter} placeholder="All statuses" clearable value={status} onChange={value=>{setStatus(value);setPage(1);}} data={screen==='Ads'?adStatuses.map(value=>({label:value,value:value.toLowerCase()})):screen==='Users'?['active','suspended']:screen==='Reports'?['open','resolved','dismissed']:['pending','approved','rejected']} aria-label="Filter by status"/>}{screen==='Ads'&&<SegmentedControl value={view} onChange={setView} data={['List','Gallery']} aria-label="Ad layout"/>}</Group><Text size="xs" c="dimmed">{list.loading?'Updating records…':`${list.data?.total??0} records · page ${page}`}</Text>
   {list.loading?<LoadingRows/>:list.error?<EmptyState title="Records could not load" description="The server could not complete this request." action="Retry" onAction={list.reload}/>:!rows.length?<EmptyState title="No records found" description={query||status?'Try clearing your search or filters.':'New records will appear here when they are created.'}/>:<>
    {screen==='Ads'&&<ul className={`${styles.adList} ${view==='Gallery'?'post-list post-gallery':'post-list'}`}>{rows.map(row=>{const ad=mapAd(row),href=publicAdHref(ad);return <PostCard key={ad.id} href={href||undefined} title={ad.title} label={(ad.targets[0]&&countriesByCity.get(ad.targets[0])||'No destinations')+(ad.targets.length>1?` +${ad.targets.length-1} more`:'')} description={ad.description} details={<Group gap="xs"><Text size="xs">#{ad.id} · @{ad.owner}</Text><Status value={ad.status}/></Group>} actions={adMenu(ad)} thumbnail={ad.images?.[0]?<img src={ad.images[0]} alt="" loading="lazy"/>:undefined}/>;})}</ul>}
    {screen==='Users'&&<UsersList rows={rows as UserRow[]} actions={{busy,
     viewAds:user=>router.push(adminRoutes.Ads+'?owner='+encodeURIComponent(user.username||'')),
     toggleVerified:user=>void action(()=>adminApi(`/admin/users/${user.id}/verified`,{method:'PATCH',body:JSON.stringify({verified:!user.verified_by_admin})}),user.verified_by_admin?`Verified badge removed from @${user.username}.`:`@${user.username} is now Verified.`),
     toggleStatus:user=>setConfirm({title:`${user.status==='active'?'Suspend':'Restore'} @${user.username}?`,description:'Access changes apply immediately and existing sessions are revoked.',run:()=>adminApi(`/admin/users/${user.id}`,{method:'PATCH',body:JSON.stringify({status:user.status==='active'?'suspended':'active'})})}),
     signInAs:user=>setConfirm({title:`Sign in as @${user.username}?`,description:'This opens a logged support session on the public site. Your admin session stays separate.',run:async()=>{const result=await adminApi<{url:string}>(`/admin/users/${user.id}/impersonate`,{method:'POST'});window.location.assign(result.url);}}),
     remove:user=>setConfirm({title:`Delete @${user.username}?`,description:'This disables the account, revokes its sessions and removes all of its ads from public listings. Records are retained for recovery.',run:()=>adminApi(`/admin/users/${user.id}`,{method:'DELETE'})}),
    }}/>}
    {(screen==='Reports'||screen==='Verification')&&<Stack>{rows.map(row=><Paper key={row.id} withBorder p="md" radius="md"><Group justify="space-between" align="start" wrap="nowrap"><Stack gap={6} style={{minWidth:0}}><Group><Status value={row.status}/><Text size="xs" c="dimmed">{new Date(row.created_at).toLocaleDateString()}</Text></Group><Text fw={600} size="sm">{screen==='Reports'?`Ad #${row.ad_id} · ${row.title}`:`@${row.username} · ${row.email}`}</Text><Text size="sm">{row.reason||row.notes||'No additional notes.'}</Text></Stack><RowMenu label="Review actions">{screen==='Reports'?<><Menu.Item leftSection={<FiCheck/>} disabled={row.status!=='open'} onClick={()=>void action(()=>adminApi(`/admin/reports/${row.id}`,{method:'PATCH',body:JSON.stringify({status:'resolved'})}),'Report resolved.')}>Mark resolved</Menu.Item><Menu.Item leftSection={<FiX/>} disabled={row.status!=='open'} onClick={()=>void action(()=>adminApi(`/admin/reports/${row.id}`,{method:'PATCH',body:JSON.stringify({status:'dismissed'})}),'Report dismissed.')}>Dismiss report</Menu.Item><Menu.Item color="red" leftSection={<FiPause/>} onClick={()=>setConfirm({title:`Pause ad #${row.ad_id}?`,description:'The reported ad will no longer be public.',run:async()=>{await adminApi(`/admin/ads/${row.ad_id}/status`,{method:'POST',body:JSON.stringify({status:'paused'})});await adminApi(`/admin/reports/${row.id}`,{method:'PATCH',body:JSON.stringify({status:'resolved'})});}})}>Pause reported ad</Menu.Item></>:<><Menu.Item leftSection={<FiImage/>} onClick={()=>void action(async()=>{const {url}=await adminApi<{url:string}>(`/admin/verifications/${row.id}/photo`);setPhoto(url);},'Private photo opened.')}>Review private photo</Menu.Item><Menu.Item color="teal" leftSection={<FiCheck/>} disabled={row.status!=='pending'} onClick={()=>void action(()=>adminApi(`/admin/verifications/${row.id}`,{method:'PATCH',body:JSON.stringify({status:'approved'})}),'Verification approved.')}>Approve verification</Menu.Item><Menu.Item color="red" leftSection={<FiX/>} disabled={row.status!=='pending'} onClick={()=>setConfirm({title:'Reject this verification?',description:'The verification request will be marked rejected.',run:()=>adminApi(`/admin/verifications/${row.id}`,{method:'PATCH',body:JSON.stringify({status:'rejected'})})})}>Reject verification</Menu.Item></>}</RowMenu></Group></Paper>)}</Stack>}
   </>}
   {!list.loading&&(list.data?.total||0)>(list.data?.pageSize||50)&&<PostPagination page={page} total={Math.ceil((list.data?.total||0)/(list.data?.pageSize||50))} onChange={(value)=>{setPage(value);window.scrollTo({top:0,behavior:'smooth'});}}/>}
  </Stack></Paper>}
  {screen==='Publish'&&<Stack>{activeImport&&<Button size="xs" variant="subtle" onClick={()=>router.push(adminRoutes.Import)} style={{alignSelf:'flex-start'}}>Back to import queue</Button>}<Publisher key={source?.id||activeImport?.id||me.data?.user.username||'new'} locations={locations} categories={categories} source={source} initial={activeImport} mode={source?'edit':'create'} onSubmit={publication} defaultOwner={me.data?.user.username}/></Stack>}
  {(screen==='Bump post'||screen==='Distribute post')&&<Stack><Paper withBorder p="md" radius="md"><form onSubmit={lookup}><Group align="end"><TextInput label="Find a post by ID" placeholder="Enter Post ID" value={postId} onChange={event=>setPostId(event.currentTarget.value)} style={{flex:1}} required/><Button type="submit" loading={finding} leftSection={<FiSearch/>}>Find post</Button></Group></form></Paper>{finding?<LoadingRows/>:found?<><FoundPost ad={found} images={found.images||[]} destinations={found.targets.map(target=>countriesByCity.get(target)||target)} onPreview={()=>setAdPreview({id:found.id,title:found.title,images:found.images||[]})} onBump={screen==='Bump post'?()=>void bump(found):undefined}/>{screen==='Distribute post'&&<Publisher key={found.id+found.targets.join(',')} source={found} locations={locations} categories={categories} mode="copy" onSubmit={publication}/>}</>:<EmptyState kind="search" title="Find an existing post" description="Enter its numeric Post ID to see its details and destinations."/>}</Stack>}
  {screen==='Team'&&<TeamCenter/>}
  {screen==='SEO'&&<SeoCenter locations={locations} categories={categories}/>}
  {screen==='Post planner'&&<PostPlanner locations={locations} categories={categories} defaultOwner={me.data?.user.username}/>}
  </>}
  <Modal opened={Boolean(photo||adPreview)} onClose={()=>{setPhoto('');setAdPreview(null);}} title={adPreview?`Post #${adPreview.id} pictures`:'Image preview'} centered size="lg">{adPreview?<PhotoGallery key={adPreview.id} title={adPreview.title} photos={adPreview.images.map(src=>({src}))} allowFullscreen={false}/>:photo&&<img src={photo} alt="Selected image" style={{width:'100%',height:'auto',maxHeight:'75vh',objectFit:'contain'}}/>}</Modal>
  <Modal opened={Boolean(confirm)} onClose={()=>{if(!busy)setConfirm(null);}} title={confirm?.title} centered><Stack><Text size="sm">{confirm?.description}</Text><Group justify="flex-end"><Button variant="default" disabled={busy} onClick={()=>setConfirm(null)}>Cancel</Button><Button color={/delete|suspend|reject|pause/i.test(confirm?.title||'')?'red':'indigo'} loading={busy} onClick={async()=>{if(confirm&&await action(confirm.run,'Action completed.'))setConfirm(null);}}>Confirm action</Button></Group></Stack></Modal>
  </Box></AppShell.Main></AppShell><AdminMobileNavigation onCreate={()=>{setSource(undefined);setActiveImportId(null);}} may={may} manager={manager}/></div>;
}

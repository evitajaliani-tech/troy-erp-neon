// Pin pg's current certificate and hostname checks before the legacy SSL
// aliases change meaning. Leave explicit libpq compatibility and custom TLS
// settings alone. Never write the connection string to logs.
export function postgresOptions(connectionString){
 const options={connectionString,connectionTimeoutMillis:12000};
 if(URL.canParse(connectionString)){
  const url=new URL(connectionString);
  const params=url.searchParams;
  if(params.get('uselibpqcompat')!=='true' && params.getAll('sslmode').length===1 &&
     ['prefer','require','verify-ca'].includes(params.get('sslmode'))){
   params.set('sslmode','verify-full');
   options.connectionString=url.href;
  }
  // pg replaces the SSL object if one of these URL options is present.
  if(['sslmode','sslcert','sslkey','sslrootcert'].some(key=>params.get(key)))return options;
 }
 return {...options,ssl:{rejectUnauthorized:true}};
}

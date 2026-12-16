import {execFileSync} from 'node:child_process';
import {mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {clientFiles} from './build.mjs';

const root = fileURLToPath(new URL('..',import.meta.url));
const output = join(root,'打包输出');
const filename = 'ReviewWatch.zip';
// 只复制实际发布需要的文件，避免将本地凭证、历史压缩包或托管平台配置带上。
const files = [
  'README.md','package.json','.gitignore','server.mjs','worker/index.js',
  '启动看板.command','关闭看板.command','打包看板.command',
  'scripts/mac.zsh','scripts/package.mjs','scripts/build.mjs','scripts/build.sh',
  'scripts/check-openapi.mjs','scripts/validate-artifact.mjs',
  'test/core.test.mjs','test/browser.e2e.cjs','deploy/reviewwatch.nginx.conf',
  ...clientFiles.map(([name])=>'src/'+name)
];

await mkdir(output,{recursive:true});
const temporary = await mkdtemp(join(output,'.reviewwatch-'));
const stage = join(temporary,'ReviewWatch');
const archive = join(temporary,filename);
const run = (file,args) => execFileSync(file,args,{cwd:stage,stdio:'inherit'});

try {
  console.log('正在整理源码和运行脚本…');
  for (const file of files) {
    const source = join(root,file);
    if (await realpath(source) !== source) throw Error('不打包符号链接 '+file);
    const bytes = await readFile(source);
    if (/-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----\s+[A-Za-z0-9+/]{32}/.test(bytes.toString('utf8'))) {
      throw Error('发现疑似明文私钥，已停止打包。请检查 '+file);
    }
    const to = join(stage,file);
    await mkdir(dirname(to),{recursive:true});
    await writeFile(to,bytes,{mode:/\.(command|sh)$/.test(file)?0o755:0o644});
  }
  console.log('正在测试并构建部署包…');
  run(process.execPath,['--test','test/core.test.mjs']);
  run(process.execPath,['scripts/build.mjs']);
  run(process.execPath,['scripts/validate-artifact.mjs']);
  // 独立部署不需要 Sites 的占位清单。
  await rm(join(stage,'dist','.openai'),{recursive:true,force:true});
  // macOS 自带的 ditto 没有为中文文件名设置 ZIP 的 UTF-8 标记。
  const options = {cwd:temporary, stdio:'inherit', env:{...process.env,COPYFILE_DISABLE:'1'}};
  if (process.platform==='darwin') {
    execFileSync('/usr/bin/tar',['--format','zip','--options','zip:hdrcharset=UTF-8',
      '-cf',archive,'ReviewWatch'],options);
  } else {
    execFileSync('zip',['-q','-r',archive,'ReviewWatch'],options);
  }
  run('unzip',['-tqq',archive]);
  // 构建、测试、ZIP 完整性校验全部成功后才替换旧包。
  await rename(archive,join(output,filename));
  console.log('打包完成  '+join(output,filename));
} finally {
  await rm(temporary,{recursive:true,force:true});
}

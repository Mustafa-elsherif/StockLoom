// Run the same allocation functions as the browser. This process emits no SKU codes.
import {readFileSync} from 'node:fs';
import {replay} from '../web/intake.mjs';
import assert from 'node:assert/strict';

const {groups,percents}=JSON.parse(readFileSync(0,'utf8'));
const output=[];
for (const [first,sales] of Object.entries(groups)) {
  for (const percent of percents) {
    for (let t=32;t<52;t++) {
      const volume=replay(sales,t,percent,'units');
      const full=replay(sales,t,percent,'lines');
      assert.equal(volume.used,full.used);
      assert.deepEqual(volume.proportional,full.proportional);
      assert.deepEqual(volume.actual,full.actual);
      const methods=[volume.priority,full.priority,volume.proportional];
      const active=volume.actual.filter(q=>q>0).length;
      output.push([Number(first),percent,t+1,volume.used,volume.demand,active,
                   ...methods.map(v=>v.matched),...methods.map(v=>v.shortItems)]);
    }
  }
}
process.stdout.write(JSON.stringify(output));

const { taskData } = require('../src/agent/publish');
const project = require('../src/middleware/publicFields');
const fields = { ...require('../../shared/contracts/v1/examples/OPEN.json').data.fields, title:'取快递' };
const now = Date.parse(fields.deadline)-10000;

test('exact cents and Shanghai wall time', () => {
  expect(taskData({...fields,rewardFen:101},7,now)).toMatchObject({
    publisherId:7,maxAcceptors:1,reward:'1.01',deadline:'2030-05-01 12:00:00',
  });
});
test('expired confirmation', () => {
  expect(() => taskData(fields,7,now+10000)).toThrow();
});
test.each([{pickupCode:'fake'},{location:'宿舍301室'},{rewardFen:0},{packageCount:1.5}])(
  'invalid public fields %j', patch => {
    expect(() => taskData({...fields,...patch},7,now)).toThrow();
  });
test('legacy room identifiers stay out of order and notification text', () => {
  const data = { cancelReason: '送到Ａ－３０１', content: '请到B302', title:'北门取件' };
  expect(JSON.parse(JSON.stringify(data,project))).toEqual({
    cancelReason:'已隐藏', content:'已隐藏', title:'北门取件',
  });
});
test('legacy nested privacy', () => {
  const row = {pickup_code:'fake',pickupCode:'fake',title:'宿舍301室',location:'北门'};
  expect(JSON.parse(JSON.stringify([row],project))).toEqual([{title:'已隐藏',location:'北门'}]);
});

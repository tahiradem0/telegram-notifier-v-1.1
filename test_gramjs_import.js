const telegram = require("telegram");
console.log('telegram exports:', Object.keys(telegram));
const { Api } = telegram;

if (Api) {
    console.log('Api found.');
    if (Api.auth) {
        console.log('Api.auth keys:', Object.keys(Api.auth));
        if (Api.auth.SignIn) console.log('Api.auth.SignIn found!');
    } else {
        console.log('Api.auth is undefined.');
    }
} else {
    console.log('Api not found in telegram export.');
}

try {
    const tlApi = require("telegram/tl/api");
    console.log('telegram/tl/api exports:', Object.keys(tlApi));
    if (tlApi.Api && tlApi.Api.auth) {
        console.log('tlApi.Api.auth.SignIn exists:', !!tlApi.Api.auth.SignIn);
    }
} catch (e) {
    console.log('Error require telegram/tl/api:', e.message);
}

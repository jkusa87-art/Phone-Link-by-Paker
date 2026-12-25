/* wspólny interfejs → folder programu */
const fs = require('fs'), path = require('path');
fs.cpSync(path.join(__dirname, '..', 'shared'), path.join(__dirname, 'app'), { recursive: true });

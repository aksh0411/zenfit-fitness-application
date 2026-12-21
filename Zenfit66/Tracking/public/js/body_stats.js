(() => {
  const $ = id => document.getElementById(id);
  const user = JSON.parse(zenfitStorage.getItem('zenfit_user') || '{}');
  const profile = {...user, ...JSON.parse(zenfitStorage.getItem('zenfitProfile') || '{}')};
  const name = user.fullName || profile.name || 'User';
  $('userName').textContent = name;
  $('initials').textContent = name.trim().split(/\s+/).slice(0,2).map(part => Array.from(part)[0]).join('').toUpperCase();
  const goal = profile.goal || user.fitnessGoal;
  $('userGoal').textContent = goal ? 'Goal · ' + goal : 'No goal set';
  const height = Number(profile.height), weight = Number(profile.weight), age = Number(profile.age);
  if (height > 0) $('height').textContent = height + ' cm';
  if (weight > 0) $('weight').textContent = weight + ' kg';
  if (height > 0 && weight > 0) {
    $('bmi').textContent = (weight / (height / 100) ** 2).toFixed(1);
    if (age > 0 && ['Male','Female'].includes(profile.gender)) {
      const bmr = 10*weight + 6.25*height - 5*age + (profile.gender === 'Male' ? 5 : -161);
      $('bmr').textContent = Math.round(bmr) + ' kcal/day';
      $('hint').textContent = 'BMR estimates energy used at rest, before exercise.';
    } else $('hint').textContent = 'Add age and gender in your dashboard profile to estimate BMR.';
  } else $('hint').textContent = 'Add your height and weight in Health to see your BMI.';
  const fat = Number.parseFloat(profile.bodyFat);
  if (fat > 0 && fat <= 100) {
    $('composition').hidden = false;
    $('bodyFat').textContent = fat + '%';
    $('fatProgress').style.width = fat + '%';
  }
  const photo = $('profilePhoto');
  photo.onload = () => { photo.hidden = false; $('initials').hidden = true; };
  photo.onerror = () => { photo.hidden = true; $('initials').hidden = false; };
  const saved = zenfitStorage.getItem('zenfitProfilePhoto');
  if (saved?.startsWith('data:image/')) photo.src = saved;
  $('photoUpload').onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 400;
      const side = Math.min(bitmap.width,bitmap.height);
      canvas.getContext('2d').drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,400,400);
      bitmap.close();
      const image = canvas.toDataURL('image/jpeg',0.85);
      zenfitStorage.setItem('zenfitProfilePhoto',image);
      photo.src = image;
      $('photoStatus').textContent = 'Photo saved on this device only';
    } catch {
      $('photoStatus').textContent = 'Could not save this image. Check storage or try another photo.';
    }
  };
})();

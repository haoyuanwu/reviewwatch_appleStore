// One request description serves both the signing client and the read-only relay.
// No browser-supplied Apple host, path, field list, method or next-page URL is accepted.
export const itemFields = ['appStoreVersion','inAppPurchaseVersion','subscriptionVersion',
  'subscriptionGroupVersion','appEvent','appCustomProductPageVersion','appStoreVersionExperiment',
  'appStoreVersionExperimentV2','appAssetLibraryImage','appAssetLibraryVideo','backgroundAssetVersion',
  'gameCenterAchievementVersion','gameCenterActivityVersion','gameCenterChallengeVersion',
  'gameCenterLeaderboardSetVersion','gameCenterLeaderboardVersion','retentionMessageVersion'];

export function appleRequest(action, id = '', cursor = '') {
  if (typeof cursor !== 'string' || cursor.length > 1600 || /[\x00-\x1f]/.test(cursor)) throw Error('Invalid cursor');
  const listing = action === 'apps' || action === 'names';
  if (typeof id !== 'string' || (listing ? id !== '' : !/^[a-zA-Z0-9_-]{1,90}$/.test(id))) throw Error('Invalid identifier');
  const versions = 'platform,versionString,appVersionState,createdDate';
  let path, query;
  switch (action) {
    case 'apps':
      path='/v1/apps';
      query={sort:'name',limit:100,include:'appStoreIcon,appStoreVersions',
        'fields[apps]':'name,bundleId,appStoreIcon,appStoreVersions','fields[buildIcons]':'iconAsset',
        'fields[appStoreVersions]':versions,'limit[appStoreVersions]':20};
      break;
    case 'names':
      path='/v1/apps'; query={sort:'name',limit:200,'fields[apps]':'name,bundleId'}; break;
    case 'versions':
      path=`/v1/apps/${id}/appStoreVersions`; query={limit:200,'fields[appStoreVersions]':versions}; break;
    case 'submissions':
      path=`/v1/apps/${id}/reviewSubmissions`;
      query={limit:200,include:'appStoreVersionForReview',
        'fields[reviewSubmissions]':'platform,state,submittedDate,appStoreVersionForReview',
        'fields[appStoreVersions]':versions}; break;
    case 'items':
      path=`/v1/reviewSubmissions/${id}/items`;
      query={limit:200,include:'appStoreVersion,inAppPurchaseVersion,subscriptionVersion,subscriptionGroupVersion,appEvent',
        'fields[reviewSubmissionItems]':['state',...itemFields].join(','),
        'fields[appStoreVersions]':versions,'fields[inAppPurchaseVersions]':'version,state,inAppPurchase',
        'fields[subscriptionVersions]':'version,state','fields[subscriptionGroupVersions]':'version,state',
        'fields[appEvents]':'referenceName,eventState'}; break;
    case 'purchases':
      path=`/v1/apps/${id}/inAppPurchasesV2`;
      query={limit:200,include:'versions','fields[inAppPurchases]':'name,productId,state,inAppPurchaseType,versions',
        'fields[inAppPurchaseVersions]':'version,state','limit[versions]':20}; break;
    case 'beta':
      path='/v1/builds';
      query={'filter[app]':id,sort:'-uploadedDate',limit:50,include:'preReleaseVersion,betaAppReviewSubmission',
        'fields[builds]':'version,uploadedDate,preReleaseVersion,betaAppReviewSubmission',
        'fields[preReleaseVersions]':'version,platform','fields[betaAppReviewSubmissions]':'betaReviewState,submittedDate'}; break;
    default: throw Error('Unknown operation');
  }
  // Use the identical serialized query for the JWT and upstream GET (including sparse fieldsets).
  const qs=Object.entries(query).map(([key,value])=>key+'='+value).join('&');
  return path+'?'+qs+(cursor ? '&cursor='+encodeURIComponent(cursor) : '');
}

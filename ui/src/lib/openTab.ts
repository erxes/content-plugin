/**
 * Opens a new tab now, while the click still allows it, and points it at the address `find` gives;
 * closes it when there is none or `find` fails, and rethrows the failure.
 */
export const openTab = async (find: () => Promise<string | null>) => {
  const tab = window.open('', '_blank');

  // The site the tab opens can't reach back into erxes.
  if (tab) tab.opener = null;

  try {
    const url = await find();

    if (url && tab) tab.location.href = url;
    else tab?.close();
  } catch (error) {
    tab?.close();
    throw error;
  }
};
